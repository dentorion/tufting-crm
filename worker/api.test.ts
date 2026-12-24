import { readFileSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getPlatformProxy } from "wrangler";
import app from "./index";

let proxy: Awaited<ReturnType<typeof getPlatformProxy>>, env: any, user = "";
beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = proxy.env;
  const sql = readFileSync("schema.sql", "utf8").replace(/^--.*$/gm, "");
  await env.DB.batch(sql.split(";").filter((s) => s.trim()).map((s) => env.DB.prepare(s)));
  const s: any = await (await app.request("/api/users", { method: "POST", body: JSON.stringify({ name: "Тест" }) }, env)).json();
  user = s.users[0].id;
});
afterAll(() => proxy.dispose());

const act = async (type: string, body: object): Promise<any> =>
  (await app.request(`/api/act/${type}`, { method: "POST", headers: { "x-user": user }, body: JSON.stringify(body) }, env)).json();
const get = async (): Promise<any> => (await app.request("/api/state", {}, env)).json();
const d = "2026-12-24";

test("путь ковра от закупки до продажи", async () => {
  let s = await act("item.add", { purchase_id: crypto.randomUUID(), kind: "yarn", brand: "Фирма", model: "Bulky", color: "Белый", hex: "#ffffff", skein_g: 100, skein_m: 100, qty: 3, total: 3001, date: d });
  expect(s.skeins).toHaveLength(3);
  expect(s.yarn_price_100g).toBe(1000);
  for (const [kind, qty] of [["canvas", 40000], ["backing", 20000], ["glue", 5000], ["spray", 100], ["stick", 50]])
    s = await act("item.add", { purchase_id: crypto.randomUUID(), kind, name: kind, qty, total: 1000, date: d });
  const mat = (k: string) => s.materials.find((m: any) => m.kind === k);
  const stretch = { number: 55, date: d, material_id: mat("canvas").id };
  expect((await act("canvas.stretch", stretch)).error).toBe("no_frame");
  s = await act("frame.add", { name: "Большая", width_cm: 100, length_cm: 100, work_w_cm: 80, work_l_cm: 80 });
  const frame_id = s.frames[0].id;
  expect((await act("frame.add", { name: "большая", width_cm: 1, length_cm: 1, work_w_cm: 1, work_l_cm: 1 })).error).toBe("frame_name_taken");
  expect((await act("frame.edit", { frame_id, name: "Б", width_cm: 100, length_cm: 100, work_w_cm: 101, work_l_cm: 80 })).error).toBe("work_too_big");
  s = await act("frame.edit", { frame_id, name: "Большая", width_cm: 100, length_cm: 200, work_w_cm: 80, work_l_cm: 180 });
  expect(s.frames).toMatchObject([{ length_cm: 200, work_l_cm: 180, removed: 0 }]);
  s = await act("canvas.stretch", { frame_id, number: 55, date: d, material_id: mat("canvas").id });
  expect(mat("canvas").qty).toBe(20000);
  expect(s.canvases[0].frame_id).toBe(frame_id);
  expect((await act("frame.remove", { frame_id })).error).toBe("frame_busy");
  const canvas_id = s.canvases[0].id;
  expect((await act("canvas.stretch", { frame_id, number: 56, date: d, material_id: mat("canvas").id })).error).toBe("canvas_active");
  expect((await act("rug.add", { canvas_id, name: "Огромный", width_cm: 90, length_cm: 90 })).error).toBe("rug_too_big");
  await act("rug.add", { canvas_id, name: "Мстители", width_cm: 80, length_cm: 80 });
  s = await act("rug.add", { canvas_id, name: "Луна", width_cm: 40, length_cm: 80 });
  const [a, b] = s.rugs, ids = s.skeins.map((x: any) => x.id);
  await act("skein.take", { rug_id: a.id, skein_ids: ids });
  expect((await act("skein.take", { rug_id: b.id, skein_ids: [ids[0]] })).error).toBe("skein_busy");
  expect((await act("rug.tufted", { rug_id: a.id })).error).toBe("return_yarn_first");
  expect((await act("skein.return", { rug_id: a.id, items: [{ skein_id: ids[1], result: "left", weight_g: 101 }] })).error).toBe("weight_too_big");
  s = await act("skein.return", { rug_id: a.id, items: [
    { skein_id: ids[0], result: "used" }, { skein_id: ids[1], result: "left", weight_g: 38, to_rug_id: b.id }, { skein_id: ids[2], result: "untouched" }] });
  expect(s.rugs[0].yarn_g).toBe(162);
  expect(s.skeins.find((x: any) => x.id === ids[1])).toMatchObject({ weight_g: 38, state: "rug", rug_id: b.id });
  expect(s.skeins.find((x: any) => x.id === ids[2])).toMatchObject({ weight_g: 100, state: "shelf" });
  await act("rug.tufted", { rug_id: a.id });
  expect((await act("canvas.glue", { canvas_id, material_id: mat("glue").id, ml: 500 })).error).toBe("rugs_not_tufted");
  await act("skein.return", { rug_id: b.id, items: [{ skein_id: ids[1], result: "used" }] });
  await act("rug.tufted", { rug_id: b.id });
  await act("canvas.glue", { canvas_id, material_id: mat("glue").id, ml: 500 });
  s = await act("canvas.cut", { canvas_id });
  expect(s.rugs.map((r: any) => r.stage)).toEqual(["wait_shear", "wait_shear"]);
  s = await act("frame.remove", { frame_id });
  expect(s.frames[0].removed).toBe(1);
  expect((await act("canvas.stretch", { ...stretch, frame_id, number: 56 })).error).toBe("not_found");
  await act("rug.shear", { rug_id: a.id });
  s = await act("rug.finish", { rug_id: a.id, has_backing: true, backing_id: mat("backing").id, backing_w: 80, backing_l: 80, spray_id: mat("spray").id, spray_qty: 50, stick_id: mat("stick").id, stick_qty: 5 });
  expect(mat("backing").qty).toBe(13600);
  // пряжа 1001 + 620, ткань 320, баллон 500, палочки 100
  expect(s.rugs[0].cost).toBe(1001 + 620 + 320 + 500 + 100);
  await act("rug.shear", { rug_id: b.id });
  expect((await act("rug.finish", { rug_id: b.id })).error).toBe("choose_backing");
  s = await act("rug.finish", { rug_id: b.id, has_backing: false });
  expect(mat("backing").qty).toBe(13600);
  expect(s.rugs[1]).toMatchObject({ stage: "ready", has_backing: 0, listed: 0 });
  await act("rug.list", { rug_id: b.id, price: 30000 });
  s = await act("rug.unlist", { rug_id: b.id });
  expect(s.rugs[1].listed).toBe(0);
  s = await act("rug.list", { rug_id: b.id, price: 35000 });
  expect(s.rugs[1]).toMatchObject({ listed: 1, list_price: 35000 });
  s = await act("rug.sell", { rug_id: b.id, price: 33000, date: d });
  expect(s.rugs[1]).toMatchObject({ stage: "sold", listed: 0, has_backing: 0 });
  s = await act("rug.back", { rug_id: b.id, backing_id: mat("backing").id, backing_w: 40, backing_l: 80 });
  expect(s.rugs[1].has_backing).toBe(1);
  expect(mat("backing").qty).toBe(10400);
  expect((await act("rug.back", { rug_id: b.id, scrap: true })).error).toBe("wrong_stage");
  s = await act("rug.sell", { rug_id: a.id, price: 40000, date: d });
  expect(s.rugs[0]).toMatchObject({ stage: "sold", sold_price: 40000 });
});

test("отмена всех действий по одному возвращает пустую базу", async () => {
  let s = await get();
  for (let i = 0; i < 60; i++) {
    const e = s.events.find((x: any) => x.can_undo && !x.undone);
    if (!e) break;
    s = await act("undo", { seq: e.seq });
    expect(s.error).toBeUndefined();
  }
  for (const k of ["frames", "yarns", "skeins", "materials", "purchases", "canvases", "rugs"]) expect(s[k]).toEqual([]);
  expect((await act("undo", { seq: 1 })).error).toBe("undo_stale");
});

test("двое берут один моток одновременно: получает только один", async () => {
  let s = await act("item.add", { purchase_id: crypto.randomUUID(), kind: "yarn", brand: "Ф", model: "М", color: "Ц", hex: "#000000", skein_g: 100, skein_m: 100, qty: 1, total: 0, date: d });
  s = await act("item.add", { purchase_id: crypto.randomUUID(), kind: "canvas", name: "к", qty: 100, total: 0, date: d });
  s = await act("frame.add", { name: "Р", width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 });
  s = await act("canvas.stretch", { frame_id: s.frames[0].id, number: 1, date: d, material_id: s.materials[0].id });
  s = await act("rug.add", { canvas_id: s.canvases[0].id, name: "А", width_cm: 1, length_cm: 1 });
  const p = { rug_id: s.rugs[0].id, skein_ids: [s.skeins[0].id] };
  const res = await Promise.all([act("skein.take", p), act("skein.take", p)]);
  expect(res.filter((x) => x.error === "skein_busy")).toHaveLength(1);
});

test("на второй раме своё полотно; порванное списывается с коврами, рама свободна", async () => {
  let s = await act("item.add", { purchase_id: crypto.randomUUID(), kind: "canvas", name: "второе", qty: 200, total: 0, date: d });
  const material_id = s.materials.find((m: any) => m.name === "второе").id;
  s = await act("frame.add", { name: "Вторая", width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 });
  const frame_id = s.frames.find((f: any) => f.name === "Вторая").id;
  s = await act("canvas.stretch", { frame_id, number: 2, date: d, material_id });
  expect(s.canvases.filter((c: any) => c.stage === "tufting")).toHaveLength(2);
  const first = s.canvases.find((c: any) => c.number === 1), rug = s.rugs[0], skein = s.skeins[0];
  expect((await act("canvas.tear", { canvas_id: first.id })).error).toBe("return_yarn_all");
  await act("skein.return", { rug_id: rug.id, items: [{ skein_id: skein.id, result: "left", weight_g: 70 }] });
  s = await act("canvas.tear", { canvas_id: first.id });
  expect(s.rugs[0]).toMatchObject({ stage: "scrapped", yarn_g: 30 });
  expect(s.canvases.map((c: any) => c.stage)).toEqual(["tufting", "torn"]);
  expect((await act("rug.add", { canvas_id: first.id, name: "Б", width_cm: 1, length_cm: 1 })).error).toBe("wrong_stage");
  s = await act("frame.remove", { frame_id: first.frame_id });
  expect(s.error).toBeUndefined();
});

test("макет: загрузка, просмотр, отмена и отказ чужим файлам", async () => {
  const c = (await get()).canvases.find((x: any) => x.stage === "tufting");
  const send = (bytes: number[]) => app.request(`/api/canvases/${c.id}/mockup`, { method: "POST", headers: { "x-user": user }, body: new Uint8Array(bytes) }, env);
  expect(((await (await send([60, 115, 118, 103])).json()) as any).error).toBe("bad_image");
  let s: any = await (await send([0x89, 0x50, 0x4e, 0x47, 1, 2])).json();
  const key = s.canvases.find((x: any) => x.id === c.id).mockup;
  const file = await app.request(`/api/files/${key}`, {}, env);
  expect(file.headers.get("content-type")).toBe("image/png");
  expect((await file.arrayBuffer()).byteLength).toBe(6);
  expect((await app.request("/api/files/00.png", {}, env)).status).toBe(404);
  s = await act("undo", { seq: s.events[0].seq });
  expect(s.canvases.find((x: any) => x.id === c.id).mockup).toBeNull();
});

test("магазин: ссылка обязательна онлайн, материалы обязательны всегда", async () => {
  const shop = { name: "Лавка", platform: "offline", kinds: ["glue", "yarn"], comment: "Скидка по средам" };
  expect((await act("shop.add", { ...shop, platform: "allegro" })).error).toBe("bad_url");
  expect((await act("shop.add", { ...shop, kinds: [] })).error).toBe("choose_kinds");
  let s = await act("shop.add", shop);
  expect(s.shops[0]).toMatchObject({ url: "", kinds: "yarn,glue", comment: "Скидка по средам" });
  s = await act("shop.edit", { ...shop, shop_id: s.shops[0].id, platform: "site", url: "https://example.com" });
  expect(s.shops[0]).toMatchObject({ platform: "site", url: "https://example.com" });
});

test("закупка из нескольких товаров: правка цены и количества, удаление, отмена", async () => {
  const purchase_id = crypto.randomUUID(), head = { purchase_id, date: d };
  const yarn = { ...head, kind: "yarn", brand: "Б", model: "Bulky", color: "Мята", hex: "#88ccaa", skein_g: 100, skein_m: 100 };
  await act("item.add", { ...yarn, qty: 3, total: 3000 });
  let s = await act("item.add", { ...head, kind: "tool", name: "Ножницы", qty: 1, total: 500 });
  const pur = () => s.purchases.find((x: any) => x.id === purchase_id);
  expect(pur().items).toHaveLength(2);
  const [wool, tool] = pur().items, mine = () => s.skeins.filter((k: any) => k.yarn_id === wool.yarn_id);

  // Ковёр израсходовал половину мотка, второй моток у него в работе.
  const canvas_id = s.canvases.find((x: any) => x.stage === "tufting").id;
  s = await act("rug.add", { canvas_id, name: "Цена", width_cm: 1, length_cm: 1 });
  const rug = () => s.rugs.find((r: any) => r.name === "Цена"), rug_id = rug().id;
  const ids = mine().slice(0, 2).map((k: any) => k.id);
  await act("skein.take", { rug_id, skein_ids: ids });
  s = await act("skein.return", { rug_id, items: [{ skein_id: ids[0], result: "left", weight_g: 50 }] });
  expect(rug().cost).toBe(500);

  const edit = { ...yarn, item_id: wool.id, yarn_id: wool.yarn_id };
  s = await act("item.edit", { ...edit, color: "Мятный", qty: 3, total: 6000 });
  expect(rug().cost).toBe(1000);
  expect(s.yarns.find((y: any) => y.id === wool.yarn_id).color).toBe("Мятный");
  expect((await act("item.edit", { ...edit, qty: 1, total: 6000 })).error).toBe("item_used");
  expect((await act("item.edit", { ...edit, skein_g: 50, qty: 3, total: 6000 })).error).toBe("skein_g_used");
  expect((await act("item.remove", { item_id: wool.id })).error).toBe("item_used");
  s = await act("item.edit", { ...edit, qty: 2, total: 4000 });
  expect(mine()).toHaveLength(2);
  s = await act("item.edit", { ...edit, qty: 4, total: 8000 });
  expect(mine()).toHaveLength(4);

  // Инструмент заменили новым товаром, потом удалили: старые названия не остаются в списках.
  s = await act("item.edit", { ...head, item_id: tool.id, kind: "tool", name: "Нож", qty: 2, total: 700 });
  expect(s.materials.filter((m: any) => m.kind === "tool").map((m: any) => [m.name, m.qty])).toEqual([["Нож", 2]]);
  const before = pur();
  s = await act("item.remove", { item_id: tool.id });
  expect([pur().items.length, s.materials.some((m: any) => m.kind === "tool")]).toEqual([1, false]);
  s = await act("undo", { seq: s.events[0].seq });
  expect(pur()).toEqual(before);
  s = await act("purchase.edit", { purchase_id, date: "2026-12-20" });
  expect(pur().bought_on).toBe("2026-12-20");
});

test("правка материала пересчитывает списанное, удаление последнего товара убирает закупку", async () => {
  const purchase_id = crypto.randomUUID(), head = { purchase_id, date: d, kind: "canvas" };
  let s = await act("item.add", { ...head, name: "Лён", qty: 200, total: 0 });
  const item = s.purchases.find((x: any) => x.id === purchase_id).items[0], edit = { ...head, item_id: item.id, material_id: item.material_id, name: "Лён" };
  const left = () => s.materials.find((m: any) => m.id === item.material_id);
  s = await act("frame.add", { name: "Мини", width_cm: 10, length_cm: 10, work_w_cm: 5, work_l_cm: 5 });
  s = await act("canvas.stretch", { frame_id: s.frames.find((f: any) => f.name === "Мини").id, number: 900, date: d, material_id: item.material_id });
  s = await act("item.edit", { ...edit, qty: 200, total: 1000 });
  const cost = await env.DB.prepare("SELECT cost FROM moves WHERE material_id = ? AND qty < 0").bind(item.material_id).first();
  expect(cost.cost).toBe(-500);
  expect((await act("item.edit", { ...edit, qty: 99, total: 1000 })).error).toBe("item_used");
  expect((await act("item.remove", { item_id: item.id })).error).toBe("item_used");
  s = await act("item.edit", { ...edit, qty: 100, total: 1000 });
  expect(left().qty).toBe(0);
  const second = crypto.randomUUID();
  s = await act("item.add", { purchase_id: second, date: d, kind: "tool", name: "Игла", qty: 1, total: 1 });
  s = await act("item.remove", { item_id: s.purchases.find((x: any) => x.id === second).items[0].id });
  expect(s.purchases.some((x: any) => x.id === second)).toBe(false);
});
