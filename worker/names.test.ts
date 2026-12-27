import { expect, test } from "vitest";
import { act, app, buy, env, get, YARN } from "./testing";

const names = (list: { name: string }[]) => list.map((x) => x.name);

test("тот же человек в другом регистре второй раз не заводится", async () => {
  const add = (name: string) =>
    app.request(
      "/api/users",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) },
      env,
    );
  await add(" ТЕСТ ");
  await add("Анна  Мария");
  await add("анна мария");
  expect(names((await get()).users)).toEqual(["Анна Мария", "Тест"]);
});

test("одинаковых магазинов нет, правка самого магазина проходит", async () => {
  const shop = { name: "Пряжа онлайн", platform: "offline", kinds: ["yarn"] };
  const s = await act("shop.add", shop);
  expect((await act("shop.add", { ...shop, name: "пряжа  ОНЛАЙН" })).error).toBe("name_taken");
  const edited = await act("shop.edit", { ...shop, shop_id: s.shops[0].id, name: "Пряжа Онлайн" });
  expect(names(edited.shops)).toEqual(["Пряжа Онлайн"]);
});

test("убранная площадка возвращается, а не заводится второй раз", async () => {
  const { platforms } = await get(),
    olx = platforms.find((p: any) => p.name === "OLX");
  await act("platform.remove", { id: olx.id });
  const s = await act("platform.add", { name: "olx" });
  expect(s.platforms).toHaveLength(platforms.length);
  expect(s.platforms.find((p: any) => p.id === olx.id)).toMatchObject({ name: "OLX", removed: 0 });
});

test("похожий цвет, фирма или материал: сервер переспрашивает и без согласия ничего не пишет", async () => {
  const yarn = { ...YARN, brand: "YarnArt", model: "Norway", color: "30", qty: 1, total: 100 };
  await buy(yarn);
  await buy({ kind: "glue", name: "Клей ПВА", qty: 1, total: 100, can_g: 1000 });
  const before = await get();
  expect(await buy({ ...yarn, color: "030" })).toEqual({ error: "similar_name", subject: "YarnArt Norway 30" });
  expect(await buy({ ...yarn, brand: "Yarn Art" })).toEqual({ error: "similar_name", subject: "YarnArt" });
  const glue = { kind: "glue", name: "Клей-ПВА", qty: 1, total: 100, can_g: 1000 };
  expect(await buy(glue)).toEqual({ error: "similar_name", subject: "Клей ПВА" });
  expect(await get()).toEqual(before);

  const s = await buy({ ...yarn, color: "030", new_name: true });
  expect(s.yarns.map((y: any) => y.color)).toEqual(["30", "030"]);
});

test("фирму убрали из справочника и ввели снова: написание прежнее, переименование доходит до пряжи", async () => {
  const yarn = { ...YARN, brand: "Alize", model: "Maxi", color: "1", qty: 1, total: 100 };
  let s = await buy(yarn);
  await act("brand.remove", { id: s.brands.find((b: any) => b.name === "Alize").id });
  s = await buy({ ...yarn, brand: "ALIZE", model: "maxi", color: "2" });
  expect(names(s.brands)).toContain("Alize");
  expect(names(s.models)).toContain("Maxi");

  await act("brand.remove", { id: s.brands.find((b: any) => b.name === "Alize").id });
  s = await act("brand.add", { name: "alize" });
  s = await act("brand.edit", { id: s.brands.find((b: any) => b.name === "alize").id, name: "Ализе" });
  expect(s.yarns.filter((y: any) => y.brand === "Ализе")).toHaveLength(2);
});
