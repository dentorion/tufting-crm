import { beforeAll, beforeEach, expect, test } from "vitest";
import { planLine } from "../src/lib/stock";
import { act, buy, d, env, get, stretched, YARN } from "./testing";

const NORWAY = { ...YARN, brand: "YarnArt", model: "Norway", color: "30", hex: "#111111" };
const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
/** Отмена возвращает всё, кроме самой истории. Порядок строк не важен. */
const data = ({ events: _, ...s }: any) =>
  Object.fromEntries(
    Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => JSON.stringify(x)).sort() : v]),
  );
const yarn = (s: any, color: string) => s.yarns.find((y: any) => y.color === color);
const weights = (s: any, yarn_id: string) =>
  s.skeins
    .filter((k: any) => k.yarn_id === yarn_id)
    .map((k: any) => k.full_g)
    .sort((a: number, b: number) => b - a);

let canvas_id = "";
beforeAll(async () => {
  canvas_id = await stretched();
});
beforeEach(async () => {
  for (const t of [
    "minimums",
    "yarn_usage",
    "skeins",
    "purchase_items WHERE yarn_id IS NOT NULL",
    "yarns",
    "models",
    "brands",
  ])
    await env.DB.prepare(`DELETE FROM ${t}`).run();
});

test("покупка 5 мотков создаёт ровно 5, вторая покупка того же добавляет мотки к той же пряже", async () => {
  let s = await buy({ ...NORWAY, qty: 5, total: 5000 });
  expect(s.skeins).toHaveLength(5);
  // Другой регистр, лишние пробелы и другой вес мотка: пряжа всё та же.
  s = await buy({ ...NORWAY, brand: " yarnart ", model: "NORWAY", color: " 30 ", skein_g: 50, qty: 3, total: 1500 });
  expect(s.yarns).toMatchObject([{ brand: "YarnArt", model: "Norway", color: "30", skein_g: 50 }]);
  expect(weights(s, s.yarns[0].id)).toEqual([100, 100, 100, 100, 100, 50, 50, 50]);
  expect(s.brands).toHaveLength(1);
  s = await buy({ ...NORWAY, color: "Тёмно  синий", qty: 1, total: 1 });
  s = await buy({ ...NORWAY, color: "ТЁМНО СИНИЙ", qty: 1, total: 1 });
  expect(s.yarns.map((y: any) => y.color)).toEqual(["30", "Тёмно синий"]);
  expect((await buy({ ...NORWAY, color: " ", qty: 1, total: 1 })).error).toBe("bad_input");
});

test("план закупки считает мотки из разных закупок вместе", async () => {
  await buy({ ...NORWAY, qty: 3, total: 3000 });
  let s = await buy({ ...NORWAY, color: "31", qty: 9, total: 1 });
  s = await buy({ ...NORWAY, skein_g: 50, qty: 2, total: 1000 });
  const yarn_id = yarn(s, "30").id;
  s = await act("plan.add", { yarn_id, min_qty: 4 });
  expect(planLine(s, s.minimums[0])).toMatchObject({ have: 5, low: false, name: "YarnArt Norway 30" });
  s = await act("plan.edit", { rule_id: s.minimums[0].id, min_qty: 5 });
  expect(planLine(s, s.minimums[0])).toMatchObject({ have: 5, low: true });
});

test("правка старой закупки: вес меняется только в ней и не подставляется в новую из-за цены", async () => {
  await buy({ ...NORWAY, qty: 2, total: 2000 });
  let s = await buy({ ...NORWAY, skein_g: 50, qty: 1, total: 500 });
  const old = s.purchases.flatMap((p: any) => p.items).find((i: any) => i.skein_g === 100),
    { purchase_id, id: item_id, yarn_id } = old;
  const edit = { ...NORWAY, purchase_id, item_id, yarn_id, date: d, qty: 2 };
  s = await act("item.edit", { ...edit, total: 2400 });
  expect(s.yarns[0].skein_g).toBe(50);
  expect(s.yarn_price_100g).toBe(1160);
  s = await act("item.edit", { ...edit, skein_g: 200, total: 2400 });
  expect(weights(s, yarn_id)).toEqual([200, 200, 50]);
  // Ввели ту же пряжу как новую: она остаётся.
  s = await act("item.edit", { ...edit, yarn_id: null, total: 2400 });
  expect(s.yarns).toMatchObject([{ id: yarn_id }]);
});

test("правка закупки сделала две пряжи одинаковыми: соединяются после согласия, отмена возвращает", async () => {
  await buy({ ...NORWAY, qty: 3, total: 3000 });
  let s = await buy({ ...NORWAY, color: "300", hex: "#d8c3a5", qty: 2, total: 2000 });
  const [good, wrong] = [yarn(s, "30").id, yarn(s, "300").id],
    item = s.purchases.flatMap((p: any) => p.items).find((i: any) => i.yarn_id === wrong);
  // Из ошибочной пряжи уже набивали.
  s = await act("rug.add", { canvas_id, name: "Ковёр", width_cm: 1, length_cm: 1 });
  const rug_id = s.rugs.find((r: any) => r.name === "Ковёр").id;
  await act("skein.take", { rug_id, skein_ids: [s.skeins.find((k: any) => k.yarn_id === wrong).id] });
  await act("skein.return", { rug_id, yarns: [{ yarn_id: wrong, full_g: 100, whole: 0, left: [40] }] });
  await act("plan.add", { yarn_id: good, min_qty: 2 });
  const before = await act("plan.add", { yarn_id: wrong, min_qty: 7 });

  // Оттенок в форме остался от ошибочной записи: верную пряжу он не перекрашивает.
  const { purchase_id, id: item_id } = item,
    edit = { ...NORWAY, hex: "#d8c3a5", purchase_id, item_id, yarn_id: wrong, date: d };
  expect((await act("item.edit", { ...edit, qty: 3, total: 3000 })).error).toBe("yarn_merge");
  expect(data(await get())).toEqual(data(before));
  s = await act("item.edit", { ...edit, qty: 3, total: 3000, merge: true });
  expect(s.yarns).toMatchObject([{ id: good, hex: NORWAY.hex }]);
  expect(weights(s, good)).toHaveLength(6);
  expect(s.minimums).toMatchObject([{ yarn_id: good, min_qty: 7 }]);
  expect(s.writeoffs[0]).toMatchObject({ yarn_id: good, qty: 60 });
  expect(data(await undo())).toEqual(data(before));
});

test("переименование фирмы и модели соединяет совпавшую пряжу, минимум остаётся больший", async () => {
  await buy({ ...NORWAY, qty: 3, total: 3000 });
  await buy({ ...NORWAY, brand: "Yarn Art", color: "31", qty: 1, total: 1 });
  let s = await buy({ ...NORWAY, brand: "Yarn Art", qty: 2, total: 2000 });
  const [kept, extra] = ["YarnArt", "Yarn Art"].map(
    (b) => s.yarns.find((y: any) => y.brand === b && y.color === "30").id,
  );
  await act("plan.add", { yarn_id: kept, min_qty: 6 });
  await act("plan.add", { yarn_id: extra, min_qty: 2 });
  // Правильную фирму убрали из списка, поэтому её название свободно.
  const before = await act("brand.remove", { id: s.brands.find((b: any) => b.name === "YarnArt").id });
  const rename = { id: before.brands[0].id, name: "YarnArt" };
  expect((await act("brand.edit", rename)).error).toBe("yarn_merge");
  s = await act("brand.edit", { ...rename, merge: true });
  expect(s.yarns.map((y: any) => `${y.brand} ${y.color}`).sort()).toEqual(["YarnArt 30", "YarnArt 31"]);
  expect(weights(s, kept)).toHaveLength(5);
  expect(s.minimums).toMatchObject([{ yarn_id: kept, min_qty: 6 }]);
  expect(data(await undo())).toEqual(data(before));
});

test("мотки разного веса у одного ковра сдают отдельно", async () => {
  await buy({ ...NORWAY, qty: 2, total: 2000 });
  let s = await buy({ ...NORWAY, skein_g: 50, qty: 2, total: 1000 });
  const yarn_id = s.yarns[0].id,
    skein_ids = s.skeins.map((k: any) => k.id);
  s = await act("rug.add", { canvas_id, name: "Разный вес", width_cm: 1, length_cm: 1 });
  const rug_id = s.rugs.find((r: any) => r.name === "Разный вес").id;
  await act("skein.take", { rug_id, skein_ids });
  const heavy = { yarn_id, full_g: 100, whole: 1, left: [] },
    light = { yarn_id, full_g: 50, whole: 0, left: [20] };
  expect((await act("skein.return", { rug_id, yarns: [heavy, heavy] })).error).toBe("bad_input");
  s = await act("skein.return", { rug_id, yarns: [heavy, light] });
  expect(s.skeins.map((k: any) => k.weight_g).sort()).toEqual([100, 20]);
  expect(s.writeoffs[0]).toMatchObject({ yarn_id, qty: 180 });
});

test("исправление веса: остаток и расход вместе всегда дают вес мотка", async () => {
  let s = await buy({ ...NORWAY, qty: 1, total: 1000 });
  const skein_id = s.skeins[0].id,
    yarn_id = s.yarns[0].id,
    adjust = (weight_g: number) => act("skein.adjust", { skein_id, weight_g }),
    usage = async () =>
      (await env.DB.prepare("SELECT rug_id, grams, cost FROM yarn_usage ORDER BY rowid").all()).results,
    journal = (x: any) => x.writeoffs.filter((w: any) => w.yarn_id === yarn_id).map((w: any) => w.qty);
  await adjust(40);
  s = await adjust(100);
  expect(journal(s)).toEqual([]);
  s = await adjust(0);
  expect(await usage()).toEqual([{ rug_id: null, grams: 100, cost: 1000 }]);
  s = await undo();

  // Несколько исправлений подряд: обратно уходит последнее, прежнее уменьшается.
  await adjust(80);
  const before = await adjust(50);
  s = await adjust(90);
  expect(journal(s)).toEqual([10]);
  expect(await usage()).toEqual([{ rug_id: null, grams: 10, cost: 100 }]);
  expect(data(await undo())).toEqual(data(before));
  expect((await usage()).map((u: any) => u.grams)).toEqual([20, 30]);
  await adjust(100);

  // 30 г ушло в ковёр: этот расход исправлением веса не трогаем, больше 70 г в мотке быть не может.
  s = await act("rug.add", { canvas_id, name: "Вес", width_cm: 1, length_cm: 1 });
  const rug_id = s.rugs.find((r: any) => r.name === "Вес").id;
  await act("skein.take", { rug_id, skein_ids: [skein_id] });
  await act("skein.back", { rug_id, skeins: [{ skein_id, weight_g: 70 }] });
  await adjust(20);
  expect((await adjust(71)).error).toBe("weight_over");
  s = await adjust(60);
  expect(await usage()).toEqual([
    { rug_id, grams: 30, cost: 300 },
    { rug_id: null, grams: 10, cost: 100 },
  ]);
  expect(s.rugs.find((r: any) => r.id === rug_id)).toMatchObject({ yarn_g: 30, cost: 300 });
});

test("начатый моток без закупки: вес можно исправить вверх, пока он не больше целого", async () => {
  let s = await buy({ ...NORWAY, qty: 1, total: 1000 });
  s = await act("yarn.add_open", { yarn_id: s.yarns[0].id, weight_g: 20 });
  const skein_id = s.skeins.find((k: any) => k.weight_g === 20).id;
  await act("skein.adjust", { skein_id, weight_g: 5 });
  s = await act("skein.adjust", { skein_id, weight_g: 50 });
  expect(s.writeoffs.filter((w: any) => w.type === "skein.adjust")).toEqual([]);
  expect(s.skeins.find((k: any) => k.id === skein_id).weight_g).toBe(50);
  expect((await act("skein.adjust", { skein_id, weight_g: 101 })).error).toBe("weight_over");
});
