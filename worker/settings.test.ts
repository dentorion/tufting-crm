import { expect, test } from "vitest";
import { act, app, buy, d, env, get, stretched, user, YARN } from "./testing";

const undoLast = async () => act("undo", { seq: (await get()).events[0].seq });

test("площадки: без дублей, удалённая остаётся в старой продаже, но больше не выбирается", async () => {
  let s = await act("platform.add", { name: "  Ярмарка " });
  const own = s.platforms.find((x: any) => x.name === "Ярмарка");
  expect((await act("platform.add", { name: "ярмарка" })).error).toBe("name_taken");
  expect((await act("platform.add", { name: "  " })).error).toBe("bad_input");
  expect((await act("platform.edit", { id: own.id, name: "OLX" })).error).toBe("name_taken");
  s = await act("platform.edit", { id: own.id, name: "Ярмарка в парке" });

  const canvas_id = await stretched();
  s = await act("rug.add", { canvas_id, name: "Проданный", width_cm: 1, length_cm: 1 });
  const rug_id = s.rugs[0].id;
  await env.DB.prepare("UPDATE rugs SET stage = 'ready'").run();
  const sell = { rug_id, price: 100, date: d, platform: own.id, has_backing: false };
  expect((await act("rug.sell", { ...sell, platform: "нет такой" })).error).toBe("not_found");
  await act("rug.sell", sell);
  s = await act("platform.remove", { id: own.id });
  expect(s.platforms.find((x: any) => x.id === own.id)).toMatchObject({ name: "Ярмарка в парке", removed: 1 });
  expect(s.sales[0].platform).toBe(own.id);
  await act("rug.return", { rug_id, date: d });
  expect((await act("rug.sell", sell)).error).toBe("not_found");
  s = await act("platform.add", { name: "Ярмарка в парке" });
  expect(s.error).toBeUndefined();
});

test("статусы: основной не удалить, свой живёт только на своём этапе и сбрасывается при переходе", async () => {
  let s = await act("status.edit", { id: "ready", name: "На полке" });
  expect(s.statuses.find((x: any) => x.id === "ready").name).toBe("На полке");
  expect((await act("status.remove", { id: "ready" })).error).toBe("status_system");
  expect((await act("status.add", { name: "Нигде", stage: "scrapped" })).error).toBe("bad_input");
  await act("status.add", { name: "Упакован", stage: "ready" });
  s = await act("status.add", { name: "На фото", stage: "ready" });
  expect((await act("status.add", { name: "упакован", stage: "sold" })).error).toBe("name_taken");
  const id = (name: string) => s.statuses.find((x: any) => x.name === name).id,
    own = () => s.statuses.filter((x: any) => !x.system).map((x: any) => x.name);
  expect(own()).toEqual(["Упакован", "На фото"]);
  s = await act("status.move", { id: id("На фото"), up: true });
  expect(own()).toEqual(["На фото", "Упакован"]);
  expect((await act("status.move", { id: id("На фото"), up: true })).error).toBe("not_found");

  const rug = () => s.rugs[0],
    rug_id = rug().id,
    before = { cost: rug().cost, stage: rug().stage };
  s = await act("rug.status", { rug_id, status_id: id("Упакован") });
  expect(rug()).toMatchObject({ ...before, status_id: id("Упакован") });
  s = await act("rug.list", { rug_id, price: 100 });
  expect(rug().status_id).toBeNull();
  expect((await act("rug.status", { rug_id, status_id: id("Упакован") })).error).toBe("wrong_stage");
  s = await undoLast();
  expect(rug().status_id).toBe(id("Упакован"));

  const packed = id("Упакован");
  s = await act("status.remove", { id: packed });
  expect(rug()).toMatchObject({ stage: "ready", status_id: null });
  s = await undoLast();
  expect(rug().status_id).toBe(packed);
  s = await act("rug.status", { rug_id, status_id: null });
  expect(rug().status_id).toBeNull();
});

test("фирмы и модели: приходят из закупок, переименование меняет пряжу, удаление её не трогает", async () => {
  await buy({ ...YARN, qty: 1, total: 100 });
  let s = await buy({ ...YARN, brand: "фирма", model: "Soft", color: "Мята", qty: 1, total: 100 });
  expect(s.brands.map((x: any) => x.name)).toEqual(["Фирма"]);
  expect(s.models.map((x: any) => x.name)).toEqual(["Bulky", "Soft"]);
  const brand_id = s.brands[0].id,
    soft = s.models[1].id;
  expect((await act("model.add", { brand_id, name: "SOFT" })).error).toBe("name_taken");
  s = await act("brand.edit", { id: brand_id, name: "Клубок" });
  expect(s.yarns.map((x: any) => x.brand)).toEqual(["Клубок", "Клубок"]);
  s = await act("model.edit", { id: soft, name: "Extra Soft" });
  expect(s.yarns.map((x: any) => x.model)).toEqual(["Bulky", "Extra Soft"]);
  s = await undoLast();
  expect(s.yarns.map((x: any) => x.model)).toEqual(["Bulky", "Soft"]);

  s = await act("brand.remove", { id: brand_id });
  expect([s.brands, s.models]).toEqual([[], []]);
  expect(s.yarns).toHaveLength(2);
  s = await undoLast();
  expect([s.brands.length, s.models.length]).toEqual([1, 2]);
});

/** Меняет личную настройку, как это делает экран. */
async function setOwn(path: string, body: object, id = user): Promise<any> {
  const headers = { "content-type": "application/json", "x-user": id };
  return (await app.request(`/api/${path}`, { method: "POST", headers, body: JSON.stringify(body) }, env)).json();
}

test("иконка: у каждого своя, до выбора пусто, чужое значение не сохраняется, в историю не попадает", async () => {
  let s = await setOwn("users", { name: "Второй" });
  const other = s.users.find((u: any) => u.name === "Второй").id,
    icons = (s: any) => [user, other].map((id) => s.users.find((u: any) => u.id === id).icon),
    events = s.events.length;
  expect(icons(s)).toEqual([null, null]);
  for (const icon of ["cat", "", null, 1, ["man"]]) expect((await setOwn("icon", { icon })).error).toBe("bad_input");
  expect((await setOwn("icon", { icon: "man" }, "unknown")).error).toBe("no_user");
  expect(icons(await setOwn("icon", { icon: "woman" }))).toEqual(["woman", null]);
  s = await setOwn("icon", { icon: "man" }, other);
  expect(icons(s)).toEqual(["woman", "man"]);
  expect(icons(await setOwn("icon", { icon: "man" }))).toEqual(["man", "man"]);
  expect(icons(await get())).toEqual(["man", "man"]);
  expect(s.events).toHaveLength(events);
});

test("часовой пояс: у каждого свой, неизвестный не сохраняется, в историю не попадает", async () => {
  const set = (timezone: unknown, id = user) => setOwn("timezone", { timezone }, id);
  const events = (await get()).events.length;
  expect((await set("Mars/Base")).error).toBe("bad_input");
  expect((await set("Europe/Warsaw", "other")).error).toBe("no_user");
  let s = await set("Europe/Warsaw");
  const zone = () => s.users.find((u: any) => u.id === user).timezone;
  expect(zone()).toBe("Europe/Warsaw");
  s = await set(null);
  expect(zone()).toBeNull();
  expect(s.events).toHaveLength(events);
});
