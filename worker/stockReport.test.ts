// Рапорт по складу на настоящих действиях: равенство движения и стоимость остатка.
import { beforeEach, expect, test } from "vitest";
import { enoughFor, movement, stockValue, supplies, yarnLeft } from "../shared/stockReport";
import { act, buy, d, env, get, recount, stretched, YARN } from "./testing";

const TODAY = "2099-01-01";
const span = (from = "", to = "") => ({
  ...{ from, to, today: TODAY },
  dayOf: (w: { date: string | null; at: string }) => w.date ?? w.at.slice(0, 10),
});
/** Строки движения складываются в остаток, а остаток тот же, что в «Главном». */
function moved(s: any, ...period: string[]) {
  const m = movement(s, span(...period));
  expect(m.start + m.arrived + m.work + m.other + m.recount + m.rounding).toBe(m.end);
  if (!period[1]) expect(m.end).toBe(stockValue(s).materials);
  return m;
}
const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const ok = async (type: string, body: object) => {
  const s = await act(type, body);
  expect(s.error).toBeUndefined();
  return s;
};
const TABLES = ["yarn_usage", "moves", "glue_cans", "skeins", "purchase_items", "purchases", "rugs", "canvases"];
beforeEach(async () => {
  for (const t of [...TABLES, "frames", "materials", "yarns", "rug_norms"])
    await env.DB.prepare(`DELETE FROM ${t}`).run();
  await env.DB.prepare("DELETE FROM events").run();
});

test("пустой склад: нули, норм нет и вывода нет", async () => {
  const s = await get();
  expect(moved(s)).toEqual({ start: 0, arrived: 0, work: 0, other: 0, recount: 0, rounding: 0, end: 0, uncounted: 0 });
  expect(enoughFor(supplies(s))).toBeNull();
  expect(supplies(s).every((x) => x.rugs === null && x.amount === 0)).toBe(true);
});

test("приход, списание и пересчёт по разным строкам, отменённое не считается", async () => {
  await buy({ ...YARN, qty: 3, total: 1000, date: "2026-01-10" });
  await buy({ kind: "tool", name: "Ножницы", qty: 1, total: 5000 });
  let s = await buy({ kind: "stick", name: "Палочки", qty: 10, total: 700, date: "2026-02-10" });
  const stick = s.materials.find((m: any) => m.kind === "stick").id,
    off = { reason: "other", comment: "" };
  // 33 г с мотка за 334 гроша: 110, остальное округляется.
  s = await ok("stock.writeoff", { ...off, skein_ids: [s.skeins[0].id], qty: 33, date: "2026-02-15" });
  await ok("stock.writeoff", { ...off, material_id: stick, qty: 5, date: "2026-03-01" });
  s = await undo();
  s = await ok("stock.recount", { material_id: stick, was: 10, now: 8 });
  const all = moved(s);
  expect(all).toMatchObject({ start: 0, arrived: 1700, work: 0, other: -110, recount: -140 });
  expect(Math.abs(all.rounding)).toBeLessThanOrEqual(1);
  expect(stockValue(s).tools).toBe(5000);
  // Конец одного месяца это начало следующего.
  const [january, february] = [moved(s, "2026-01-01", "2026-01-31"), moved(s, "2026-02-01", "2026-02-28")];
  expect(january).toMatchObject({ start: 0, arrived: 1000, end: 1000 });
  expect(february).toMatchObject({ start: 1000, arrived: 700, other: -110, end: 1590 });
});

test("закупки только для учёта цен отдельно, найденный моток приходит пересчётом", async () => {
  await act("item.add", { ...YARN, purchase_id: crypto.randomUUID(), date: d, off_stock: true, qty: 1, total: 444 });
  let s = await buy({ ...YARN, qty: 1, total: 1000 });
  s = await ok("yarn.add_open", { yarn_id: s.yarns[0].id, weight_g: 40 });
  expect(moved(s)).toMatchObject({ arrived: 1000, uncounted: 444, recount: 289, end: 1289 });
  // Моток из найденных тратят, а его приход прежний.
  const open = s.skeins.find((k: any) => k.weight_g === 40).id;
  s = await ok("stock.writeoff", { skein_ids: [open], qty: 40, date: d, reason: "other", comment: "" });
  expect(moved(s)).toMatchObject({ recount: 289, other: -289, end: 1000 });
  await undo();
  s = await undo();
  expect(moved(s)).toMatchObject({ recount: 0, other: 0, end: 1000 });
});

test("пересчёт пряжи и клея в обе стороны: равенство держится", async () => {
  let s = await buy({ ...YARN, qty: 2, total: 999 });
  s = await buy({ kind: "glue", name: "Клей", qty: 1, can_g: 1000, total: 777 });
  const yarn_id = s.yarns[0].id;
  s = await ok("stock.writeoff", { skein_ids: [s.skeins[0].id], qty: 60, date: d, reason: "other", comment: "" });
  const open = s.skeins.find((k: any) => k.weight_g === 40).id;
  s = await recount({ yarn_id }, {}, { [open]: 70 });
  expect(s.error).toBeUndefined();
  expect(moved(s).other).toBe(-150);
  s = await recount({ yarn_id }, {}, { [open]: 21 });
  expect(moved(s).recount).toBeLessThan(0);
});

test("остаток до приложения вносят пересчётом: он приходит по средней цене закупок", async () => {
  const past = (item: object) =>
    act("item.add", { purchase_id: crypto.randomUUID(), date: d, off_stock: true, ...item });
  await past({ kind: "canvas", name: "Полотно", qty: 40_000, total: 8_000 });
  await past({ kind: "canvas", name: "Другое", qty: 10_000, total: 1_000 });
  await past({ kind: "glue", name: "Клей", qty: 1, can_g: 1_000, total: 1_200 });
  let s = await past({ ...YARN, qty: 2, total: 2_000 });
  const spent = s.purchases,
    id = (name: string) => s.materials.find((m: any) => m.name === name).id;
  s = await ok("stock.recount", { material_id: id("Полотно"), was: 0, now: 40_000 });
  expect(s.materials.find((m: any) => m.name === "Полотно")).toMatchObject({ qty: 40_000, value: 7_200 });
  expect(s.events[0].data).toMatchObject({ from: 0, to: 40_000, cost: 7_200 });
  s = await recount({ material_id: id("Клей") }, { whole: [{ full_g: 1_000, was: 0, now: 1 }] });
  s = await recount({ yarn_id: s.yarns[0].id }, { added: [30] });
  expect(moved(s)).toMatchObject({ arrived: 0, recount: 7_200 + 1_200 + 300, end: 8_700, rounding: 0 });
  expect(s.purchases).toEqual(spent);
  // Недостача уходит по той же цене, отмена возвращает всё как было.
  s = await ok("stock.recount", { material_id: id("Полотно"), was: 40_000, now: 30_000 });
  expect(moved(s)).toMatchObject({ recount: 6_900, end: 6_900 });
  for (let i = 0; i < 4; i++) s = await undo();
  expect(moved(s)).toMatchObject({ recount: 0, end: 0 });
  // Закупок такого не было: без стоимости.
  s = await buy({ kind: "stick", name: "Подарок", qty: 1, total: 0 });
  s = await ok("stock.recount", { material_id: id("Подарок"), was: 1, now: 5 });
  expect(s.events[0].data.cost).toBeUndefined();
});

test("в работу: полотно и пряжа ковра. Взятая пряжа ещё на складе, но на новые ковры её не считаем", async () => {
  const canvas_id = await stretched();
  let s = await buy({ ...YARN, qty: 3, total: 3000 });
  s = await ok("rug.add", { canvas_id, name: "Кот", width_cm: 5, length_cm: 5 });
  const rug_id = s.rugs[0].id,
    skein_id = s.skeins[0].id;
  await ok("norms.save", { yarn: 100, canvas: 50, backing: 10, spray: 0 });
  s = await ok("skein.take", { rug_id, skein_ids: [skein_id] });
  expect(moved(s)).toMatchObject({ work: 0, end: 3000 });
  const [canvas, yarn, glue, spray, , backing] = supplies(s);
  expect(yarn).toEqual({ kind: "yarn", amount: 300, taken: 100, value: 3000, rugs: 2 });
  expect([canvas.rugs, backing.rugs, glue.rugs, spray.rugs]).toEqual([0, 0, null, Infinity]);
  expect(enoughFor([yarn, glue, spray])).toEqual({ rugs: 2, first: ["yarn"] });
  expect(enoughFor(supplies(s))).toEqual({ rugs: 0, first: ["canvas", "backing"] });
  s = await ok("skein.back", { rug_id, skeins: [{ skein_id, weight_g: 25 }] });
  expect(moved(s)).toMatchObject({ work: -750, end: 2250 });
});

test("пряжа по моделям и цветам, закончившейся нет", async () => {
  await buy({ ...YARN, qty: 1, total: 100 });
  await buy({ ...YARN, color: "Синий", qty: 2, total: 400 });
  const s = await buy({ ...YARN, model: "Norway", color: "1", qty: 1, total: 900 });
  expect(yarnLeft(s).map((x) => [x.yarn.model, x.grams, x.value, x.colors.map((c) => c.yarn.color)])).toEqual([
    ["Bulky", 300, 500, ["Синий", "Белый"]],
    ["Norway", 100, 900, ["1"]],
  ]);
});

test("день, когда выставили: у внесённого сразу в продажу его нет, после снятия и отмены тоже верный", async () => {
  let s = await ok("rug.enter", { step: "listed", name: "Старый", has_backing: false, places: [] });
  const at = (x: any) => x.rugs[0].listed_at,
    { id: rug_id } = s.rugs[0];
  expect(at(s)).toBeNull();
  s = await ok("rug.unlist", { rug_id });
  s = await ok("rug.list", { rug_id, places: [] });
  const listed = s.events[0].at;
  expect(at(s)).toBe(listed);
  s = await ok("rug.unlist", { rug_id });
  expect(at(s)).toBeNull();
  expect(at(await undo())).toBe(listed);
  expect(at(await undo())).toBeNull();
});
