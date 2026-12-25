import { expect, test } from "vitest";
import { act, buy, d, env, get, YARN } from "./testing";

const material = (s: any, name: string) => s.materials.find((m: any) => m.name === name);
const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
/** Отмена возвращает всё, кроме самой истории. */
const without = ({ events: _, ...s }: any) => s;
async function undoRestores(before: any) {
  expect(without(await undo())).toEqual(without(before));
}

let number = 100;
/** Полотно с коврами, за которыми не числится пряжа: его можно клеить. */
async function onFrame(...names: string[]): Promise<string> {
  let s = await buy({ kind: "canvas", name: "Полотно", qty: 10_000, total: 0 });
  const frame = `Рама ${++number}`;
  s = await act("frame.add", { name: frame, width_cm: 100, length_cm: 100, work_w_cm: 90, work_l_cm: 90 });
  const frame_id = s.frames.find((f: any) => f.name === frame).id,
    stock = s.materials.find((m: any) => m.name === "Полотно" && m.qty >= 10_000);
  s = await act("canvas.stretch", { frame_id, number, date: d, material_id: stock.id });
  const canvas_id = s.canvases.find((c: any) => c.number === number).id;
  for (const name of names) await act("rug.add", { canvas_id, name, width_cm: 40, length_cm: 40 });
  return canvas_id;
}
const rugOf = async (name: string) => (await get()).rugs.find((r: any) => r.name === name);

test("сдача пряжи: разница попадает в «Списания» одной записью на вид и один раз", async () => {
  let s = await buy({ ...YARN, qty: 4, total: 4000 });
  s = await buy({ ...YARN, color: "Чёрный", hex: "#000000", qty: 2, total: 2000 });
  const [white, black] = ["Белый", "Чёрный"].map((c) => s.yarns.find((y: any) => y.color === c).id);
  const canvas_id = await onFrame();
  s = await act("rug.add", { canvas_id, name: "Пример", width_cm: 40, length_cm: 40 });
  const rug_id = (await rugOf("Пример")).id;
  const taken = await act("skein.take", { rug_id, skein_ids: s.skeins.map((k: any) => k.id) });
  expect(taken.skeins.every((k: any) => k.rug_id === rug_id)).toBe(true);

  // Белый сдали, чёрный ещё нужен и остаётся у ковра.
  s = await act("skein.return", { rug_id, yarns: [{ yarn_id: white, full_g: 100, whole: 1, left: [58] }] });
  const shelf = s.skeins.filter((k: any) => k.state === "shelf").map((k: any) => k.weight_g);
  expect(shelf.sort()).toEqual([100, 58]);
  expect(s.skeins.filter((k: any) => k.rug_id === rug_id)).toHaveLength(2);
  expect(s.writeoffs.filter((w: any) => w.yarn_id === white)).toMatchObject([
    { qty: 242, rug_id, type: "skein.return" },
  ]);
  expect((await rugOf("Пример")).yarn_g).toBe(242);
  await undoRestores(taken);

  const back = (...yarns: object[]) => act("skein.return", { rug_id, yarns });
  expect((await back()).error).toBe("bad_input");
  expect((await back({ yarn_id: white, full_g: 100, whole: 1, left: [0] })).error).toBe("bad_input");
  expect((await back({ yarn_id: white, full_g: 100, whole: 1 })).error).toBe("bad_input");
  const twice = { yarn_id: white, full_g: 100, whole: 1, left: [] };
  expect((await back(twice, twice)).error).toBe("bad_input");
  s = await back(
    { yarn_id: white, full_g: 100, whole: 4, left: [] },
    { yarn_id: black, full_g: 100, whole: 0, left: [] },
  );
  expect(s.writeoffs.filter((w: any) => w.rug_id === rug_id)).toMatchObject([{ yarn_id: black, qty: 200 }]);
  expect((await back(twice)).error).toBe("skein_busy");
});

test("клей: новая банка, начатая с расхождением, две банки, закончилась", async () => {
  await buy({ kind: "glue", name: "Клей", qty: 2, can_g: 5000, total: 10_000 });
  const cans = async () => (await get()).glue_cans.map((c: any) => [c.left_g, c.tare_g]),
    qty = async () => material(await get(), "Клей").qty,
    log = async (canvas_id: string | null) =>
      (await get()).writeoffs
        .filter((w: any) => w.type === "canvas.unframe" && w.canvas_id === canvas_id)
        .map((w: any) => w.qty);
  const [first, second] = (await get()).glue_cans.map((c: any) => c.id);
  expect(await qty()).toBe(10_000);

  let canvas_id = await onFrame("А", "Б");
  const glue = (...list: object[]) => act("canvas.unframe", { canvas_id, cans: list });
  expect((await glue()).error).toBe("bad_input");
  expect((await glue({ can_id: first, after_g: 4000 })).error).toBe("bad_input");
  expect((await glue({ can_id: first, before_g: 5300 })).error).toBe("bad_input");
  expect((await glue({ can_id: first, before_g: 4900, after_g: 4000 })).error).toBe("glue_before_low");
  let before = await get();
  await glue({ can_id: first, before_g: 5300, after_g: 4300 });
  await undoRestores(before);
  let s = await glue({ can_id: first, before_g: 5300, after_g: 4300 });
  expect(s.events[0].data).toMatchObject({ grams: 1000, count: 2 });
  expect(await cans()).toEqual([
    [4000, 300],
    [5000, null],
  ]);
  expect(await log(canvas_id)).toEqual([1000]);
  // Срезки нет: ковры сразу ждут стрижку, рама свободна.
  expect((await rugOf("А")).stage).toBe("wait_shear");
  expect((await rugOf("Б")).stage).toBe("wait_shear");
  const frame_id = s.canvases.find((c: any) => c.id === canvas_id).frame_id;
  await buy({ kind: "canvas", name: "Полотно", qty: 10_000, total: 0 });
  expect((await act("frame.remove", { frame_id })).error).toBeUndefined();
  await undo();

  // До проклейки банка легче, чем была: 50 г это исправление остатка, на полотно идут только 450.
  canvas_id = await onFrame("В");
  await glue({ can_id: first, before_g: 4250, after_g: 3800 });
  expect(await log(canvas_id)).toEqual([450]);
  expect(await log(null)).toEqual([50]);
  expect(await qty()).toBe(8500);

  // Тяжелее полной банки быть не может: это опечатка, а не найденный клей.
  canvas_id = await onFrame("Опечатка");
  expect((await glue({ can_id: first, before_g: 38000, after_g: 3700 })).error).toBe("glue_before_high");

  // Две банки сразу: первая закончилась, вторая новая.
  canvas_id = await onFrame("Г");
  before = await get();
  const two = [
    { can_id: first, before_g: 3810, finished: true },
    { can_id: second, before_g: 5290, after_g: 5190 },
  ];
  expect((await glue(two[0], two[0])).error).toBe("bad_input");
  await glue(...two);
  await undoRestores(before);
  await glue(...two);
  expect(await cans()).toEqual([[4900, 290]]);
  expect((await log(canvas_id)).sort()).toEqual([100, 3510]);
  expect(await qty()).toBe(4900);
  const costs = await env.DB.prepare(
    "SELECT SUM(cost) AS cost FROM moves m JOIN materials x ON x.id = m.material_id WHERE x.name = 'Клей'",
  ).first();
  expect(Math.abs(costs.cost - 4900)).toBeLessThan(20);

  canvas_id = await onFrame("Д");
  expect((await glue({ can_id: first, before_g: 400, after_g: 350 })).error).toBe("not_enough");
});

test("клей записывают, пока полотно сохнет: ковры проклеены, при снятии с рамы он второй раз не списывается", async () => {
  const canvas_id = await onFrame("Сохнет"),
    before = await get(),
    can = before.glue_cans[0],
    cans = [{ can_id: can.id, before_g: can.left_g + can.tare_g, after_g: can.left_g + can.tare_g - 200 }];
  expect((await act("canvas.unframe", { canvas_id })).error).toBe("bad_input");
  let s = await act("canvas.glue", { canvas_id, cans });
  const canvas = () => s.canvases.find((c: any) => c.id === canvas_id);
  expect(canvas()).toMatchObject({ stage: "tufting", glue_g: 200 });
  expect((await rugOf("Сохнет")).stage).toBe("tufted");
  expect((await act("canvas.unframe", { canvas_id, cans })).error).toBe("glue_recorded");
  expect((await act("canvas.unframe", { canvas_id, no_weight: true })).error).toBe("glue_recorded");
  const skein_ids = [(await buy({ ...YARN, qty: 1, total: 0 })).skeins.at(-1).id];
  expect((await act("skein.take", { rug_id: (await rugOf("Сохнет")).id, skein_ids })).error).toBe("wrong_stage");
  await undo();
  const extra = { canvas_id, name: "Поздний", width_cm: 10, length_cm: 10 };
  expect((await act("rug.add", extra)).error).toBe("already_glued");

  const recorded = await get();
  s = await act("canvas.unframe", { canvas_id });
  expect(canvas()).toMatchObject({ stage: "glued", glue_g: 200 });
  expect(s.materials).toEqual(recorded.materials);
  expect((await rugOf("Сохнет")).stage).toBe("wait_shear");
  await undoRestores(recorded);
  await undoRestores(before);
  s = await act("canvas.unframe", { canvas_id, cans });
  expect(canvas()).toMatchObject({ stage: "glued", glue_g: 200 });
});

test("продажа: без ткани нужен ответ, приклеенная при продаже списывается той же операцией", async () => {
  await buy({ kind: "backing", name: "Ткань", qty: 10_000, total: 1000 });
  let s = await buy({ kind: "stick", name: "Палочки", qty: 10, total: 100 });
  const { id: rug_id } = await rugOf("Сохнет"),
    sell = { rug_id, price: 5000, date: d };
  const glued = {
    has_backing: true,
    backing_id: material(s, "Ткань").id,
    backing_w: 40,
    backing_l: 40,
    stick_id: material(s, "Палочки").id,
    stick_qty: 3,
  };
  const before = await act("rug.finish", { rug_id, has_backing: false });
  expect((await act("rug.sell", sell)).error).toBe("choose_backing");
  expect((await act("rug.sell", { ...sell, ...glued, stick_qty: 11 })).error).toBe("not_enough");
  s = await act("rug.sell", { ...sell, ...glued });
  expect(await rugOf("Сохнет")).toMatchObject({ stage: "sold", has_backing: 1 });
  expect((await rugOf("Сохнет")).backed_at).toBeTruthy();
  expect([material(s, "Ткань").qty, material(s, "Палочки").qty]).toEqual([8400, 7]);
  await undoRestores(before);

  s = await act("rug.sell", { ...sell, has_backing: false });
  expect(await rugOf("Сохнет")).toMatchObject({ stage: "sold", has_backing: 0 });
  expect(material(s, "Ткань").qty).toBe(10_000);
  expect((await act("rug.back", { rug_id, scrap: true })).error).toBe("wrong_stage");
  // После возврата ткань можно приклеить, и при новой продаже вопроса уже нет.
  await act("rug.return", { rug_id, date: d });
  await act("rug.back", { rug_id, scrap: true });
  expect((await act("rug.sell", sell)).error).toBeUndefined();
});

test("клей: списание вручную из банки и целой банкой, правка закупки", async () => {
  let s = await buy({ kind: "glue", name: "Другой клей", qty: 3, can_g: 900, total: 3000 });
  const { id: material_id } = material(s, "Другой клей"),
    item = s.purchases.flatMap((p: any) => p.items).find((i: any) => i.material_id === material_id);
  expect(item).toMatchObject({ qty: 3, can_g: 900 });
  const mine = () => s.glue_cans.filter((c: any) => c.material_id === material_id),
    ids = mine().map((c: any) => c.id);
  const off = (body: object) => act("stock.writeoff", { date: d, reason: "defect", ...body });
  expect((await off({ material_id, qty: 100 })).error).toBe("bad_input");
  expect((await off({ can_ids: [ids[0]], qty: 901 })).error).toBe("not_enough");
  expect((await off({ can_ids: [ids[0], (await get()).glue_cans[0].id], qty: 1000 })).error).toBe("bad_input");

  const head = { item_id: item.id, material_id, date: d, kind: "glue", name: "Другой клей", total: 3000 };
  let before = await get();
  s = await act("item.edit", { ...head, qty: 4, can_g: 1000 });
  expect(mine().map((c: any) => c.left_g)).toEqual([1000, 1000, 1000, 1000]);
  expect(material(s, "Другой клей").qty).toBe(4000);
  await undoRestores(before);
  s = await act("item.edit", { ...head, qty: 2, can_g: 1000 });
  expect([mine().length, material(s, "Другой клей").qty]).toEqual([2, 2000]);
  await undoRestores(before);

  s = await off({ can_ids: ids, qty: 1000 });
  expect(mine().map((c: any) => c.left_g)).toEqual([800, 900]);
  expect(material(s, "Другой клей").qty).toBe(1700);
  expect(s.writeoffs.filter((w: any) => w.material_id === material_id)).toMatchObject([{ qty: 1000, canvas_id: null }]);
  expect((await act("item.edit", { ...head, qty: 3, can_g: 1000 })).error).toBe("can_g_used");
  expect((await act("item.edit", { ...head, qty: 1, can_g: 900 })).error).toBe("item_used");
  expect((await act("item.remove", { item_id: item.id })).error).toBe("item_used");
  s = await act("item.edit", { ...head, qty: 2, can_g: 900 });
  expect(mine().map((c: any) => c.left_g)).toEqual([800]);

  before = await buy({ kind: "glue", name: "Лишний", qty: 1, can_g: 500, total: 1 });
  const extra = before.purchases.flatMap((p: any) => p.items).find((i: any) => i.can_g === 500);
  s = await act("item.remove", { item_id: extra.id });
  expect(material(s, "Лишний")).toBeUndefined();
  await undoRestores(before);
});

test("клей-спрей списывается банкой без ковра, испорченный ковёр уходит из работы", async () => {
  let s = await buy({ kind: "spray", name: "Спрей", qty: 150, total: 1500 });
  const material_id = material(s, "Спрей").id;
  s = await act("spray.empty", { material_id });
  expect(material(s, "Спрей").qty).toBe(50);
  expect(s.writeoffs[0]).toMatchObject({ material_id, qty: 100, rug_id: null, type: "spray.empty" });
  s = await act("spray.empty", { material_id });
  expect(material(s, "Спрей").qty).toBe(0);
  expect((await act("spray.empty", { material_id })).error).toBe("not_enough");
  expect((await act("spray.empty", { material_id: material(s, "Полотно").id })).error).toBeDefined();
  s = await undo();
  expect(material(s, "Спрей").qty).toBe(50);

  const [a, b, c] = [await rugOf("А"), await rugOf("Б"), await rugOf("Г")];
  const before = await get();
  s = await act("rug.spoil", { rug_id: a.id, comment: "Срезал лишнее" });
  expect((await rugOf("А")).stage).toBe("scrapped");
  expect(s.events[0].data).toMatchObject({ comment: "Срезал лишнее" });
  expect(s.materials).toEqual(before.materials);
  expect((await act("rug.finish", { rug_id: a.id, has_backing: false })).error).toBe("wrong_stage");
  await undoRestores(before);

  await act("rug.shear", { rug_id: b.id });
  await act("rug.spoil", { rug_id: b.id });
  expect((await rugOf("Б")).stage).toBe("scrapped");
  await act("rug.finish", { rug_id: c.id, has_backing: true, scrap: true });
  expect((await rugOf("Г")).backed_at).toBeTruthy();
  expect((await act("rug.spoil", { rug_id: c.id })).error).toBe("wrong_stage");
});

test("отмена всего подряд возвращает пустую мастерскую", async () => {
  // Список на экране ограничен, поэтому последнее действие берём прямо из базы.
  const last = () =>
    env.DB.prepare("SELECT MAX(seq) AS seq FROM events WHERE undone = 0 AND undo IS NOT NULL").first("seq");
  for (let seq = await last(); seq; seq = await last()) expect((await act("undo", { seq })).error).toBeUndefined();
  const s = await get();
  for (const k of ["materials", "glue_cans", "yarns", "skeins", "canvases", "rugs", "writeoffs", "purchases", "frames"])
    expect(s[k]).toEqual([]);
});

test("возврат посреди работы: выбранные мотки уходят на склад, остальные остаются у ковра", async () => {
  await buy({ ...YARN, color: "Бежевый", hex: "#dcc7a0", qty: 3, total: 3000 });
  let s = await buy({ ...YARN, color: "Молочный", hex: "#fffaf0", qty: 1, total: 1000 });
  const ids = (color: string) => {
    const yarn = s.yarns.find((y: any) => y.color === color);
    return s.skeins.filter((k: any) => k.yarn_id === yarn.id).map((k: any) => k.id);
  };
  const [one, two, three] = ids("Бежевый"),
    milk = ids("Молочный");
  await act("rug.add", { canvas_id: await onFrame(), name: "Замена", width_cm: 40, length_cm: 40 });
  const rug_id = (await rugOf("Замена")).id,
    back = (...skeins: object[]) => act("skein.back", { rug_id, skeins }),
    skein = (id: string) => s.skeins.find((k: any) => k.id === id);
  const taken = await act("skein.take", { rug_id, skein_ids: [one, two, three] });

  // Нетронутый моток: вес прежний, в «Списаниях» пусто, два других остались у ковра.
  s = await back({ skein_id: one, weight_g: 100 });
  expect(skein(one)).toMatchObject({ state: "shelf", rug_id: null, weight_g: 100 });
  expect([two, three].map((id) => skein(id).rug_id)).toEqual([rug_id, rug_id]);
  expect(s.writeoffs.filter((w: any) => w.rug_id === rug_id)).toEqual([]);
  expect(await rugOf("Замена")).toMatchObject({ stage: "tufting", yarn_g: 0 });
  await undoRestores(taken);

  // Одним уже набивали, другой закончился: разница списана на ковёр.
  s = await back({ skein_id: one, weight_g: 100 }, { skein_id: two, weight_g: 60 }, { skein_id: three, weight_g: 0 });
  expect(skein(two)).toMatchObject({ state: "shelf", weight_g: 60 });
  expect(skein(three)).toBeUndefined();
  expect(s.writeoffs.filter((w: any) => w.rug_id === rug_id)).toMatchObject([{ qty: 140, type: "skein.back" }]);
  await undoRestores(taken);

  expect((await back()).error).toBe("bad_input");
  expect((await back({ skein_id: one, weight_g: 101 })).error).toBe("weight_too_big");
  expect((await back({ skein_id: one })).error).toBe("bad_input");
  expect((await back({ skein_id: one, weight_g: 1 }, { skein_id: one, weight_g: 2 })).error).toBe("bad_input");
  expect((await back({ skein_id: milk[0], weight_g: 100 })).error).toBe("skein_busy");

  // Передумал: бежевый вернул нетронутым и сразу взял другой цвет.
  await back(...[one, two, three].map((skein_id) => ({ skein_id, weight_g: 100 })));
  s = await act("skein.take", { rug_id, skein_ids: milk });
  expect(s.skeins.filter((k: any) => k.rug_id === rug_id).map((k: any) => k.id)).toEqual(milk);
  expect((await rugOf("Замена")).yarn_g).toBe(0);
});
