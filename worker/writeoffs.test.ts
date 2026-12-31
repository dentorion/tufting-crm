import { expect, test } from "vitest";
import { act, buy, d, env, get, recount, reweigh, YARN, yarnPrice } from "./testing";

const off = (body: object) => act("stock.writeoff", { date: d, reason: "scraps", ...body });

test("списания: вручную и в работе попадают в журнал, отмена убирает запись, лишнего не списать", async () => {
  let s = await buy({
    kind: "canvas",
    name: "Остаток",
    qty: 8000,
    total: 800,
  });
  const m = () => s.materials.find((x: any) => x.name === "Остаток"),
    material_id = m().id;
  expect((await off({ material_id, qty: 8001 })).error).toBe("not_enough");
  expect((await off({ material_id, qty: 0 })).error).toBe("bad_input");
  expect((await off({ material_id, qty: 1, reason: "просто" })).error).toBe("bad_input");
  s = await off({ material_id, qty: 3000, comment: "обрезок" });
  expect(m().qty).toBe(5000);
  expect(s.writeoffs[0]).toMatchObject({
    material_id,
    qty: 3000,
    type: "stock.writeoff",
    reason: "scraps",
    date: d,
    comment: "обрезок",
    user: "Тест",
  });
  s = await act("undo", { seq: s.events[0].seq });
  expect(m().qty).toBe(8000);
  expect(s.writeoffs.some((w: any) => w.material_id === material_id)).toBe(false);

  s = await act("frame.add", { name: "Списания", width_cm: 50, length_cm: 100, work_w_cm: 40, work_l_cm: 90 });
  s = await act("canvas.stretch", {
    frame_id: s.frames.find((f: any) => f.name === "Списания").id,
    number: 800,
    date: d,
    material_id,
  });
  const canvas_id = s.canvases.find((c: any) => c.number === 800).id;
  expect(s.writeoffs[0]).toMatchObject({ material_id, canvas_id, qty: 5000, type: "canvas.stretch" });
  s = await off({ material_id, qty: 3000 });
  expect(m().qty).toBe(0);

  s = await buy({
    ...YARN,
    color: "Списанный",
    qty: 4,
    total: 4000,
  });
  const yarn_id = s.yarns.find((y: any) => y.color === "Списанный").id,
    mine = () => s.skeins.filter((k: any) => k.yarn_id === yarn_id),
    ids = mine().map((k: any) => k.id);
  expect((await off({ skein_ids: ids, qty: 401 })).error).toBe("not_enough");
  // 150 г из трёх мотков: первый целиком, второй наполовину, третий не тронут. В журнале одна строка.
  s = await off({ skein_ids: ids.slice(0, 3), qty: 150 });
  expect(
    mine()
      .map((k: any) => k.weight_g)
      .sort(),
  ).toEqual([100, 100, 50]);
  expect(s.writeoffs.filter((w: any) => w.yarn_id === yarn_id)).toMatchObject([{ qty: 150, rug_id: null }]);

  s = await act("rug.add", { canvas_id, name: "Списочный", width_cm: 10, length_cm: 10 });
  const rug_id = s.rugs.find((r: any) => r.name === "Списочный").id;
  await act("skein.take", { rug_id, skein_ids: [ids[2], ids[3]] });
  expect((await off({ skein_ids: [ids[2]], qty: 1 })).error).toBe("skein_busy");
  s = await act("skein.return", {
    rug_id,
    yarns: [{ yarn_id, full_g: 100, whole: 0, left: [70] }],
  });
  expect(s.writeoffs[0]).toMatchObject({ yarn_id, rug_id, qty: 130, type: "skein.return" });
  expect(s.rugs.find((r: any) => r.id === rug_id).yarn_g).toBe(130);

  // Исправление веса вниз тоже расход, а исправление обратно его убирает.
  s = await reweigh(ids[2], 60);
  expect(s.writeoffs[0]).toMatchObject({ yarn_id, qty: 10, type: "stock.recount" });
  s = await reweigh(ids[2], 70);
  expect(s.writeoffs[0]).toMatchObject({ type: "skein.return", qty: 130 });
  const item_id = s.purchases.flatMap((p: any) => p.items).find((i: any) => i.yarn_id === yarn_id).id;
  expect((await act("item.remove", { item_id })).error).toBe("item_used");
});

test("вручную списывается любой вид материала; работа с ковром даёт по одной записи на материал", async () => {
  let s = await get();
  const left: Record<string, number> = { canvas: 20000, backing: 9000, spray: 150, stick: 9, tool: 2 };
  for (const [kind, qty] of Object.entries(left))
    s = await act("item.add", {
      purchase_id: crypto.randomUUID(),
      date: d,
      kind,
      name: `Учёт ${kind}`,
      qty,
      total: 100,
    });
  const m = (kind: string) => s.materials.find((x: any) => x.name === `Учёт ${kind}`),
    logs = (kind: string) => s.writeoffs.filter((w: any) => w.material_id === m(kind).id);
  for (const kind of Object.keys(left)) {
    s = await off({ material_id: m(kind).id, qty: 1, reason: "defect" });
    expect(m(kind).qty).toBe(left[kind] - 1);
    expect(logs(kind)).toMatchObject([{ qty: 1, reason: "defect", canvas_id: null, rug_id: null }]);
  }
  s = await act("frame.add", { name: "Учётная", width_cm: 100, length_cm: 100, work_w_cm: 90, work_l_cm: 90 });
  const frame_id = s.frames.find((f: any) => f.name === "Учётная").id;
  s = await act("canvas.stretch", { frame_id, number: 910, date: d, material_id: m("canvas").id });
  expect(s.error).toBeUndefined();
  const canvas_id = s.canvases.find((c: any) => c.number === 910).id;
  s = await act("rug.add", { canvas_id, name: "Учётный", width_cm: 50, length_cm: 50 });
  const rug_id = s.rugs.find((r: any) => r.name === "Учётный").id;
  s = await buy({ kind: "glue", name: "Учётный клей", qty: 1, can_g: 700, total: 100 });
  await act("canvas.unframe", { canvas_id, cans: [{ can_id: s.glue_cans[0].id, before_g: 800, after_g: 600 }] });
  await act("rug.shear", { rug_id });
  s = await act("rug.finish", {
    rug_id,
    has_backing: true,
    backing_id: m("backing").id,
    backing_w: 50,
    backing_l: 50,
    stick_id: m("stick").id,
    stick_qty: 3,
  });
  const auto = (kind: string) => logs(kind).filter((w: any) => w.type !== "stock.writeoff");
  expect(auto("canvas")).toMatchObject([{ qty: 10000, canvas_id }]);
  expect([auto("backing"), auto("stick")]).toMatchObject([[{ qty: 2500, rug_id }], [{ qty: 3, rug_id }]]);
  // Журнал сходится с остатком, а списание рамы с новым полотном второй раз материал не считает.
  s = await buy({
    kind: "canvas",
    material_id: m("canvas").id,
    qty: 1,
    total: 0,
  });
  s = await act("canvas.stretch", { frame_id, number: 911, date: d, material_id: m("canvas").id });
  const before = s.writeoffs.length;
  s = await act("frame.remove", { frame_id, canvas_id: s.canvases.find((c: any) => c.number === 911).id });
  expect(s.writeoffs).toHaveLength(before);
  left.canvas += 1;
  for (const kind of Object.keys(left))
    expect(m(kind).qty + logs(kind).reduce((a: number, w: any) => a + w.qty, 0)).toBe(left[kind]);
});

test("пересчёт материала: недостача в списаниях, излишек по средней цене, ноль, отмена и чужое изменение", async () => {
  let s = await buy({ kind: "stick", name: "Пересчёт", qty: 10, total: 1000 });
  const m = () => s.materials.find((x: any) => x.name === "Пересчёт"),
    material_id = m().id,
    log = () => s.writeoffs.filter((w: any) => w.material_id === material_id),
    count = (was: number, now: number, request?: string) =>
      act("stock.recount", { material_id, was, now, comment: "полка" }, request);
  const purchases = s.purchases;
  expect((await count(10, 10)).error).toBe("bad_input");
  expect((await count(10, -1)).error).toBe("bad_input");
  s = await count(10, 7, "same");
  s = await count(10, 7, "same");
  expect(m().qty).toBe(7);
  expect(log()).toMatchObject([{ qty: 3, type: "stock.recount", comment: "полка", rug_id: null }]);
  // Окно открыли, когда было 10: поверх чужого изменения не записываем.
  expect((await count(10, 8)).error).toBe("stock_changed");
  s = await count(7, 9);
  expect(m().qty).toBe(9);
  expect(log()).toHaveLength(1);
  expect(s.events[0].data).toMatchObject({ from: 7, to: 9, comment: "полка" });
  expect(s.purchases).toEqual(purchases);
  const cost = async () =>
    (await env.DB.prepare("SELECT SUM(cost) AS c FROM moves WHERE material_id = ?").bind(material_id).first()).c;
  // Осталось 7 по 1,00 и нашлись 2. Средняя цена всех палочек из закупок этого файла 0,58.
  expect(await cost()).toBe(816);
  s = await count(9, 0);
  expect([m().qty, await cost()]).toEqual([0, 0]);
  s = await act("undo", { seq: s.events[0].seq });
  s = await act("undo", { seq: s.events.find((e: any) => e.can_undo && !e.undone).seq });
  expect([m().qty, await cost()]).toEqual([7, 700]);
});

test("пересчёт пряжи: открытый моток, пропажа и находка; взятые в работу не считаются", async () => {
  let s = await buy({ ...YARN, color: "Счёт", qty: 4, total: 4000 });
  const yarn_id = s.yarns.find((y: any) => y.color === "Счёт").id,
    mine = () => s.skeins.filter((k: any) => k.yarn_id === yarn_id),
    weights = () =>
      mine()
        .map((k: any) => k.weight_g)
        .sort((a: number, b: number) => b - a),
    whole = (was: number, now: number) => [{ full_g: 100, was, now }],
    log = () => s.writeoffs.filter((w: any) => w.yarn_id === yarn_id).map((w: any) => w.qty);
  // Три нетронутых и один начатый вместо четырёх: списано 40 г, а не целый моток.
  s = await recount({ yarn_id }, { whole: whole(4, 3), added: [60] });
  expect([weights(), log()]).toEqual([[100, 100, 100, 60], [40]]);
  expect((await recount({ yarn_id }, { whole: whole(4, 2) })).error).toBe("stock_changed");
  expect((await recount({ yarn_id }, { open: [] })).error).toBe("stock_changed");
  expect((await recount({ yarn_id }, { added: [101] })).error).toBe("unit_too_heavy");
  s = await recount({ yarn_id }, { whole: whole(3, 5) });
  expect([mine().length, log()]).toEqual([6, [40]]);
  const price = yarnPrice(s);
  s = await act("undo", { seq: s.events[0].seq });
  expect([weights(), yarnPrice(s)]).toEqual([[100, 100, 100, 60], price]);
  const open = mine().find((k: any) => k.weight_g === 60);
  s = await recount({ yarn_id }, { whole: whole(3, 0), open: [{ id: open.id, was: 60, now: 0 }] });
  expect([weights(), log()]).toEqual([[], [360, 40]]);
});

test("пересчёт клея: начатую банку взвешивают с пластиком, банки и общий остаток сходятся", async () => {
  let s = await buy({ kind: "glue", name: "Счёт клея", qty: 2, can_g: 1000, total: 2000 });
  const m = () => s.materials.find((x: any) => x.name === "Счёт клея"),
    material_id = m().id,
    cans = () => s.glue_cans.filter((c: any) => c.material_id === material_id),
    whole = (was: number, now: number) => [{ full_g: 1000, was, now }];
  const left = () => {
    const list = cans().map((c: any) => c.left_g);
    expect(list.reduce((a: number, b: number) => a + b, 0)).toBe(m().qty);
    return list.sort((a: number, b: number) => b - a);
  };
  s = await recount({ material_id }, { whole: whole(2, 1), added: [700] });
  expect(left()).toEqual([1000, 700]);
  await env.DB.prepare("UPDATE glue_cans SET tare_g = 90 WHERE material_id = ? AND left_g = 700")
    .bind(material_id)
    .run();
  const { id } = cans().find((c: any) => c.left_g === 700),
    weighed = (now: number) => recount({ material_id }, { open: [{ id, was: 700, now }] });
  expect((await weighed(80)).error).toBe("can_too_light");
  expect((await weighed(1091)).error).toBe("glue_before_high");
  s = await weighed(590);
  expect(left()).toEqual([1000, 500]);
  expect(s.writeoffs[0]).toMatchObject({ material_id, qty: 200, type: "stock.recount" });
  // Нашли ещё две банки: ни к одной закупке они не относятся.
  s = await recount({ material_id }, { whole: whole(1, 3) });
  expect(left()).toEqual([1000, 1000, 1000, 500]);
  s = await act("undo", { seq: s.events[0].seq });
  expect(left()).toEqual([1000, 500]);
  s = await recount({ material_id }, { whole: whole(1, 0), open: [{ id, was: 500, now: 0 }] });
  expect(left()).toEqual([]);
  // Всё закончилось, потом банка нашлась.
  s = await recount({ material_id }, { whole: whole(0, 1) });
  expect(left()).toEqual([1000]);
});
