import { expect, test } from "vitest";
import { materialsOf } from "../shared/costs";
import { withMoreYarn } from "../shared/usage";
import { act, buy, d, env, get, stretched, YARN } from "./testing";

const named = (s: any, name: string) => s.rugs.find((r: any) => r.name === name);
const without = ({ events: _, events_total: __, ...s }: any) => s;
/** Всё, чего указанный расход касаться не должен. */
const stockOf = ({ skeins, materials, glue_cans, writeoffs, purchases, minimums, rug_norms, yarns }: any) => ({
  ...{ skeins, materials, glue_cans, writeoffs, purchases, minimums, rug_norms, yarns },
});
const usageOf = (s: any, rug_id: string) =>
  s.rug_usage.filter((x: any) => x.rug_id === rug_id).map((x: any) => [x.yarn_id ?? x.kind, x.qty]);
const undoLast = (s: any) => act("undo", { seq: s.events.find((e: any) => e.can_undo && !e.undone).seq });

test("расход готового ковра: пряжа и материалы или сумма, склад не меняется", async () => {
  // 100 г Bulky стоят 10 zł и 20 zł, в среднем 15 zł за любой цвет. Norway даром: цены нет.
  await buy({ ...YARN, qty: 1, total: 1000 });
  await buy({ ...YARN, color: "Чёрный", qty: 1, total: 2000 });
  await buy({ ...YARN, model: "Norway", qty: 1, total: 0 });
  await buy({ kind: "backing", name: "Ткань", qty: 10_000, total: 1800 });
  let s = await act("rug.enter", { step: "sold", name: "Ёж", price: 100, date: d });
  const rug_id = named(s, "Ёж").id,
    [white, black, norway] = s.yarns.map((y: any) => y.id),
    before = s;
  const save = (body: object) => act("usage.save", { rug_id, date: d, ...body }),
    prices = (s: any) => s.rug_usage.map((x: any) => [x.cost, x.priced_on]);

  s = await save({
    yarns: [
      { yarn_id: white, grams: 250 },
      { yarn_id: black, grams: 40 },
    ],
    backing: 6400,
    stick: 3,
  });
  expect(usageOf(s, rug_id)).toEqual([
    [white, 250],
    [black, 40],
    ["backing", 6400],
    ["stick", 3],
  ]);
  expect(prices(s)).toEqual([
    [3750, d],
    [600, d],
    [1152, d],
    [null, null],
  ]);
  expect(stockOf(s)).toEqual(stockOf(before));
  expect(s.events[0].data).toMatchObject({ rug: "Ёж", grams: 290 });
  expect(without(await undoLast(s))).toEqual(without(before));

  // Цена закреплена: новая закупка меняет только исправленные строки и те, что были без цены.
  s = await save({
    yarns: [
      { yarn_id: white, grams: 100 },
      { yarn_id: norway, grams: 100 },
    ],
  });
  expect(prices(s)).toEqual([
    [1500, d],
    [null, null],
  ]);
  s = await buy({ ...YARN, qty: 1, total: 3000 });
  s = await buy({ ...YARN, model: "Norway", qty: 1, total: 700 });
  expect(prices(s)).toEqual([
    [1500, d],
    [null, null],
  ]);
  const kept = s,
    later = "2027-01-15";
  s = await save({
    date: later,
    yarns: [
      { yarn_id: white, grams: 100 },
      { yarn_id: norway, grams: 100 },
      { yarn_id: black, grams: 10 },
    ],
  });
  expect(prices(s)).toEqual([
    [1500, d],
    [700, later],
    [200, later],
  ]);
  s = await save({ date: later, yarns: [{ yarn_id: white, grams: 200 }] });
  expect(prices(s)).toEqual([[4000, later]]);
  await undoLast(s);
  expect(without(await undoLast(await get()))).toEqual(without(kept));
  expect((await save({ date: "вчера", yarns: [{ yarn_id: white, grams: 5 }] })).error).toBe("bad_input");

  // Способ один: сумма убирает строки, строки убирают сумму.
  const lines = kept;
  s = await save({ own_cost: 12_000 });
  expect([named(s, "Ёж").own_cost, usageOf(s, rug_id)]).toEqual([12_000, []]);
  expect(without(await undoLast(s))).toEqual(without(lines));
  await save({ own_cost: 12_000 });
  s = await save({ yarns: [{ yarn_id: black, grams: 70 }] });
  expect([named(s, "Ёж").own_cost, usageOf(s, rug_id)]).toEqual([null, [[black, 70]]]);

  s = await act("usage.remove", { rug_id });
  expect([named(s, "Ёж").own_cost, s.rug_usage]).toEqual([null, []]);
  expect((await act("usage.remove", { rug_id })).error).toBe("not_found");
  await undoLast(s);

  for (const wrong of [
    {},
    { yarns: [] },
    { yarns: [{ yarn_id: white, grams: 0 }] },
    { yarns: [{ yarn_id: white, grams: null }] },
    {
      yarns: [
        { yarn_id: white, grams: 5 },
        { yarn_id: white, grams: 6 },
      ],
    },
    { yarns: [{ yarn_id: white, grams: 5 }], backing: 1.5 },
    { own_cost: -1 },
    { own_cost: null },
  ])
    expect((await save(wrong)).error).toBe("bad_input");
  expect((await save({ yarns: [{ yarn_id: "нет", grams: 5 }] })).error).toBe("not_found");
  expect(usageOf(await get(), rug_id)).toEqual([[black, 70]]);
});

test("указать можно только доделанному ковру, на который пряжу не списывали", async () => {
  const yarn_id = (await get()).yarns[0].id,
    canvas_id = await stretched();
  const add = async (name: string) =>
    named(await act("rug.add", { canvas_id, name, width_cm: 5, length_cm: 5 }), name).id;
  const used = await add("С расходом"),
    empty = await add("Без расхода"),
    spoiled = await add("Испорчен");
  const save = (rug_id: string, more = {}) =>
    act("usage.save", { rug_id, date: d, yarns: [{ yarn_id, grams: 10 }], ...more });
  expect((await save(empty)).error).toBe("wrong_stage");
  const skein = (await get()).skeins.find((k: any) => k.yarn_id === yarn_id);
  await act("skein.take", { rug_id: used, skein_ids: [skein.id] });
  await act("skein.back", { rug_id: used, skeins: [{ skein_id: skein.id, weight_g: 40 }] });
  await act("canvas.unframe", { canvas_id, no_weight: true });
  expect((await save(empty)).error).toBe("wrong_stage");
  for (const rug_id of [used, empty]) await act("rug.finish", { rug_id, has_backing: false });
  await act("rug.spoil", { rug_id: spoiled });

  expect((await save(used)).error).toBe("usage_recorded");
  expect((await save(spoiled)).error).toBe("wrong_stage");
  // Ткань и палочки ковра с рамы списываются при приклейке.
  expect((await save(empty, { backing: 100 })).error).toBe("bad_input");
  expect((await save(empty)).error).toBeUndefined();
  await act("rug.home", { rug_id: empty, date: d, has_backing: false });
  expect(usageOf(await save(empty, { yarns: [{ yarn_id, grams: 20 }] }), empty)).toEqual([[yarn_id, 20]]);
});

test("расход до стрижки: ткань входит в себестоимость один раз, откуда бы её ни взяли", async () => {
  let s = await buy({ kind: "backing", name: "Войлок", qty: 10_000, total: 10_000 });
  const yarn_id = s.yarns[0].id,
    backing_id = s.materials.find((m: any) => m.name === "Войлок").id,
    yarn = { yarns: [{ yarn_id, grams: 100 }] };
  const enter = async (name: string) =>
    named(await act("rug.enter", { step: "wait_shear", name, width_cm: 46, length_cm: 46 }), name).id;
  const save = (rug_id: string, more: object) => act("usage.save", { rug_id, date: d, ...more }),
    cost = (s: any, rug_id: string) =>
      materialsOf(
        s,
        s.rugs.find((r: any) => r.id === rug_id),
      ),
    glue = { has_backing: true, backing_id, backing_w: 50, backing_l: 50 };

  // Ткани ещё нет: сумма неполная.
  const bare = await enter("Бук");
  s = await save(bare, yarn);
  const ofYarn = cost(s, bare)!.total!;
  expect(cost(s, bare)!.missing).toContain("backing");
  await act("rug.shear", { rug_id: bare });
  const sheared = await save(bare, yarn);
  s = await act("rug.finish", { rug_id: bare, ...glue });
  expect(cost(s, bare)).toMatchObject({ total: ofYarn + 2_500, missing: ["canvas", "glue", "spray"] });
  expect(without(await undoLast(s))).toEqual(without(sheared));
  s = await act("rug.finish", { rug_id: bare, ...glue });
  // Списанную ткань второй раз не указать, а пряжу исправить можно.
  expect((await save(bare, { ...yarn, backing: 2_500 })).error).toBe("usage_taken");
  expect(cost(await save(bare, yarn), bare)!.total).toBe(ofYarn + 2_500);

  // Ткань указали заранее, а потом списали: остаётся списанная. Отмена возвращает указанную.
  const told = await enter("Клён"),
    before = await save(told, { ...yarn, backing: 1_000 });
  expect(cost(before, told)!.missing).not.toContain("backing");
  s = await act("rug.finish", { rug_id: told, ...glue });
  expect([usageOf(s, told), cost(s, told)!.total]).toEqual([[[yarn_id, 100]], ofYarn + 2_500]);
  expect(without(await undoLast(s))).toEqual(without(before));
  // «Ткань уже была»: со склада ничего не ушло, указанное в силе.
  s = await act("rug.finish", { rug_id: told, has_backing: true, before: true });
  expect(cost(s, told)).toEqual(cost(before, told));

  // Сумма по памяти это всё сразу, списание её не меняет.
  const memory = await enter("Вяз");
  await save(memory, { own_cost: 700 });
  s = await act("rug.finish", { rug_id: memory, ...glue });
  expect(cost(s, memory)).toMatchObject({ total: 700, isMemory: true });
});

test("удаление и соединение пряжи, удаление ковра", async () => {
  let s = await act("rug.enter", { step: "gifted", name: "Уж" });
  const rug_id = named(s, "Уж").id,
    model_id = s.models.find((m: any) => m.name === YARN.model).id;
  s = await act("color.add", { model_id, color: "Синий", hex: "#0000ff" });
  const blue = s.yarns.find((y: any) => y.color === "Синий").id,
    white = s.yarns.find((y: any) => y.color === "Белый").id;
  const usage = [
    { yarn_id: blue, grams: 30 },
    { yarn_id: white, grams: 12 },
  ];
  await act("usage.save", { rug_id, date: d, yarns: usage });
  // На пряжу ссылается расход: она прячется, а не пропадает.
  s = await act("color.remove", { id: blue });
  expect(s.yarns.find((y: any) => y.id === blue).removed).toBe(1);
  await undoLast(s);

  s = await buy({ ...YARN, color: "Синий", qty: 1, total: 500 });
  const item = s.purchases.flatMap((p: any) => p.items).find((x: any) => x.yarn_id === blue),
    edit = { purchase_id: item.purchase_id, item_id: item.id, yarn_id: blue, date: d },
    apart = s;
  s = await act("item.edit", { ...YARN, ...edit, qty: 1, total: 500, merge: true });
  expect(usageOf(s, rug_id)).toEqual([[white, 42]]);
  // Закреплённая стоимость двух строк складывается, а не считается заново.
  const costs = apart.rug_usage.filter((x: any) => x.rug_id === rug_id).map((x: any) => x.cost);
  expect(s.rug_usage.find((x: any) => x.rug_id === rug_id).cost).toBe(costs[0] + costs[1]);
  expect(without(await undoLast(s))).toEqual(without(apart));

  s = await act("rug.remove", { rug_id });
  expect(usageOf(s, rug_id)).toEqual([]);
  expect(usageOf(await undoLast(s), rug_id)).toEqual([
    [blue, 30],
    [white, 12],
  ]);
});

test("пряжа со склада прибавляется к расходу, остальное и остатки прежние", async () => {
  await buy({ ...YARN, qty: 1, total: 1000 });
  await buy({ ...YARN, color: "Серый", qty: 1, total: 2000 });
  let s = await act("rug.enter", { step: "sold", name: "Лис", price: 100, date: d });
  const rug_id = named(s, "Лис").id,
    one = s.yarns.find((y: any) => y.color === YARN.color).id,
    two = s.yarns.find((y: any) => y.color === "Серый").id,
    stock = stockOf(s);
  const add = async (yarn_id: string, grams: number, date: string) => {
    const saved = (await get()).rug_usage.filter((x: any) => x.rug_id === rug_id);
    return act("usage.save", { rug_id, date, ...withMoreYarn(saved, yarn_id, grams) });
  };
  s = await act("usage.save", { rug_id, date: d, yarns: [{ yarn_id: one, grams: 50 }], stick: 3 });
  const first = s.rug_usage.find((x: any) => x.rug_id === rug_id && x.yarn_id === one);
  s = await add(two, 20, "2027-02-01");
  const before = s;
  expect(s.rug_usage.find((x: any) => x.rug_id === rug_id && x.yarn_id === one)).toMatchObject({
    cost: first.cost,
    priced_on: first.priced_on,
  });
  s = await add(two, 15, "2027-02-02");
  expect(usageOf(s, rug_id).sort()).toEqual(
    [
      [one, 50],
      [two, 35],
      ["stick", 3],
    ].sort(),
  );
  expect(stockOf(s)).toEqual(stock);
  expect(without(await undoLast(s))).toEqual(without(before));
  await act("rug.remove", { rug_id });
});

test("«Экспорт» и «Импорт» сохраняют расход, прежние файлы без него загружаются", async () => {
  const { readTables } = await import("./export");
  const { restore } = await import("./import");
  const rug_id = named(await get(), "Ёж").id;
  await act("usage.save", { rug_id, own_cost: 5000 });
  const tables: any = await readTables(env.DB),
    kept = await get();
  expect(kept.rug_usage.length).toBeGreaterThan(0);
  const head = { format: "tufting-crm-export", formatVersion: 1, scope: "all", exportedAt: new Date().toISOString() };
  const load = (tables: object) => restore(env.DB, env.FILES, { ...head, restore: tables }, "test");
  await load(tables);
  const after = await get();
  expect([after.rugs, after.rug_usage]).toEqual([kept.rugs, kept.rug_usage]);

  const { rug_usage: _, ...old } = tables;
  // В прежнем файле нет и записей истории о новой таблице.
  const events = old.events.filter((e: any) => !e.undo?.includes("rug_usage") && !e.undo?.includes("own_cost"));
  await load({ ...old, events, rugs: old.rugs.map(({ own_cost: __, ...r }: any) => r) });
  const s = await get();
  expect([s.rug_usage, named(s, "Ёж").own_cost]).toEqual([[], null]);
});
