import { expect, test } from "vitest";
import { act, buy, d, get, YARN } from "./testing";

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
    yarns: [{ yarn_id, whole: 0, left: [70] }],
  });
  expect(s.writeoffs[0]).toMatchObject({ yarn_id, rug_id, qty: 130, type: "skein.return" });
  expect(s.rugs.find((r: any) => r.id === rug_id).yarn_g).toBe(130);

  // Исправление веса вниз тоже расход. Моток, из которого брали, с полным весом нетронутым не считается.
  s = await act("skein.adjust", { skein_id: ids[2], weight_g: 60 });
  expect(s.writeoffs[0]).toMatchObject({ yarn_id, qty: 10, type: "skein.adjust" });
  s = await act("skein.adjust", { skein_id: ids[2], weight_g: 100 });
  expect(s.writeoffs[0].qty).toBe(10);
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
  await act("rug.tufted", { rug_id });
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
