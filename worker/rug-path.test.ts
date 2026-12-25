import { expect, test } from "vitest";
import { act, buy, d, get, YARN } from "./testing";

// Тесты идут по порядку и продолжают одну историю: каждый работает с тем, что оставил предыдущий.
test("путь ковра от закупки до продажи", async () => {
  let s = await buy({
    ...YARN,
    color: "Белый",
    qty: 3,
    total: 3001,
  });
  expect(s.skeins).toHaveLength(3);
  expect(s.yarn_price_100g).toBe(1000);
  for (const [kind, qty] of [
    ["canvas", 40000],
    ["backing", 20000],
    ["spray", 100],
    ["stick", 50],
  ])
    s = await buy({ kind, name: kind, qty, total: 1000 });
  s = await buy({ kind: "glue", name: "glue", qty: 1, can_g: 5000, total: 1000 });
  const mat = (k: string) => s.materials.find((m: any) => m.kind === k);
  const stretch = { number: 55, date: d, material_id: mat("canvas").id };
  expect((await act("canvas.stretch", stretch)).error).toBe("no_frame");
  s = await act("frame.add", { name: "Большая", width_cm: 100, length_cm: 100, work_w_cm: 80, work_l_cm: 80 });
  const frame_id = s.frames[0].id;
  expect(
    (await act("frame.add", { name: "большая", width_cm: 1, length_cm: 1, work_w_cm: 1, work_l_cm: 1 })).error,
  ).toBe("frame_name_taken");
  expect(
    (await act("frame.edit", { frame_id, name: "Б", width_cm: 100, length_cm: 100, work_w_cm: 101, work_l_cm: 80 }))
      .error,
  ).toBe("work_too_big");
  s = await act("frame.edit", {
    frame_id,
    name: "Большая",
    width_cm: 100,
    length_cm: 200,
    work_w_cm: 80,
    work_l_cm: 180,
  });
  expect(s.frames).toMatchObject([{ length_cm: 200, work_l_cm: 180, removed: 0 }]);
  s = await act("canvas.stretch", { frame_id, number: 55, date: d, material_id: mat("canvas").id });
  expect(mat("canvas").qty).toBe(20000);
  expect(s.canvases[0].frame_id).toBe(frame_id);
  expect((await act("frame.remove", { frame_id })).error).toBe("frame_busy");
  const canvas_id = s.canvases[0].id;
  expect((await act("canvas.stretch", { frame_id, number: 56, date: d, material_id: mat("canvas").id })).error).toBe(
    "canvas_active",
  );
  expect((await act("rug.add", { canvas_id, name: "Огромный", width_cm: 90, length_cm: 90 })).error).toBe(
    "rug_too_big",
  );
  await act("rug.add", { canvas_id, name: "Мстители", width_cm: 80, length_cm: 80 });
  s = await act("rug.add", { canvas_id, name: "Луна", width_cm: 40, length_cm: 80 });
  const [a, b] = s.rugs,
    ids = s.skeins.map((x: any) => x.id);
  await act("skein.take", { rug_id: a.id, skein_ids: ids });
  expect((await act("skein.take", { rug_id: b.id, skein_ids: [ids[0]] })).error).toBe("skein_busy");
  expect((await act("rug.tufted", { rug_id: a.id })).error).toBe("return_yarn_first");
  const yarn_id = s.yarns[0].id,
    give = (rug_id: string, whole: number, left: number[], to_rug_id?: string) =>
      act("skein.return", { rug_id, yarns: [{ yarn_id, whole, left, to_rug_id }] });
  expect((await give(a.id, 1, [101])).error).toBe("weight_too_big");
  await give(a.id, 2, [38], b.id);
  s = await act("skein.return", { rug_id: b.id, yarns: [{ yarn_id, whole: 2, left: [38] }] });
  await act("skein.take", {
    rug_id: b.id,
    skein_ids: s.skeins.filter((x: any) => x.weight_g === 38).map((x: any) => x.id),
  });
  s = await get();
  expect(s.rugs[0].yarn_g).toBe(62);
  expect(s.skeins.map((x: any) => [x.weight_g, x.state, x.rug_id])).toEqual([
    [38, "rug", b.id],
    [100, "shelf", null],
    [100, "shelf", null],
  ]);
  await act("rug.tufted", { rug_id: a.id });
  const glue = { canvas_id, cans: [{ can_id: s.glue_cans[0].id, before_g: 5200, after_g: 4700 }] };
  expect((await act("canvas.unframe", glue)).error).toBe("rugs_not_tufted");
  await give(b.id, 0, []);
  await act("rug.tufted", { rug_id: b.id });
  s = await act("canvas.unframe", glue);
  expect(s.canvases[0].stage).toBe("glued");
  expect((await act("canvas.unframe", glue)).error).toBe("wrong_stage");
  expect(s.rugs.map((r: any) => r.stage)).toEqual(["wait_shear", "wait_shear"]);
  s = await act("frame.remove", { frame_id });
  expect(s.frames[0].removed).toBe(1);
  expect((await act("canvas.stretch", { ...stretch, frame_id, number: 56 })).error).toBe("not_found");
  await act("rug.shear", { rug_id: a.id });
  s = await act("rug.finish", {
    rug_id: a.id,
    has_backing: true,
    backing_id: mat("backing").id,
    backing_w: 80,
    backing_l: 80,
    stick_id: mat("stick").id,
    stick_qty: 5,
  });
  expect(mat("backing").qty).toBe(13600);
  expect(mat("spray").qty).toBe(100);
  expect(s.rugs[0].backed_at).toMatch(/^\d{4}-\d\d-\d\dT/);
  // пряжа, ткань 320, палочки 100; спрей по коврам не делится
  expect(s.rugs[0].cost).toBe(620 + 320 + 100);
  // Отметку «на стрижке» пропускаем, но про ткань спросят всё равно.
  expect((await act("rug.finish", { rug_id: b.id })).error).toBe("choose_backing");
  s = await act("rug.finish", { rug_id: b.id, has_backing: false });
  expect(mat("backing").qty).toBe(13600);
  expect(s.rugs[1]).toMatchObject({ stage: "ready", has_backing: 0, backed_at: null, listed: 0 });
  await act("rug.list", { rug_id: b.id, price: 30000 });
  s = await act("rug.unlist", { rug_id: b.id });
  expect(s.rugs[1].listed).toBe(0);
  s = await act("rug.list", { rug_id: b.id, price: 35000 });
  expect(s.rugs[1]).toMatchObject({ listed: 1, list_price: 35000 });
  s = await act("rug.back", { rug_id: b.id, backing_id: mat("backing").id, backing_w: 40, backing_l: 80 });
  expect(s.rugs[1].has_backing).toBe(1);
  expect(mat("backing").qty).toBe(10400);
  expect((await act("rug.back", { rug_id: b.id, scrap: true })).error).toBe("wrong_stage");
  s = await act("rug.sell", { rug_id: b.id, price: 33000, date: d });
  expect(s.rugs[1]).toMatchObject({ stage: "sold", listed: 0, has_backing: 1 });
  s = await act("rug.sell", { rug_id: a.id, price: 40000, date: d });
  expect(s.rugs[0]).toMatchObject({ stage: "sold", sold_price: 40000 });
});

test("возврат: продажа остаётся в истории, ковёр продаётся снова, действующая продажа одна", async () => {
  let s = await get();
  const rug = () => s.rugs[0],
    rug_id = rug().id,
    sales = () => s.sales.filter((x: any) => x.rug_id === rug_id);
  const back = { rug_id, date: "2026-12-26", comment: "Не подошёл цвет" };
  expect((await act("rug.return", { ...back, date: "2026-12-23" })).error).toBe("return_too_early");
  s = await act("rug.return", back);
  expect(rug()).toMatchObject({ stage: "ready", listed: 0, has_backing: 1, sold_price: null, sold_on: null });
  expect(sales()).toMatchObject([{ price: 40000, returned_on: "2026-12-26", return_comment: "Не подошёл цвет" }]);
  expect((await act("rug.return", back)).error).toBe("wrong_stage");

  const sell = { rug_id, price: 45000, date: "2026-12-27" };
  expect((await act("rug.sell", { ...sell, platform: "ebay" })).error).toBe("not_found");
  expect((await act("rug.sell", { ...sell, fee: null })).error).toBe("bad_input");
  s = await act("rug.sell", { ...sell, platform: "olx", fee: 2000, comment: "Анна" });
  expect(rug()).toMatchObject({ stage: "sold", sold_price: 45000, sold_on: "2026-12-27" });
  expect(sales()).toMatchObject([
    { platform: "olx", fee: 2000, shipping: null, comment: "Анна", returned_on: null },
    { price: 40000 },
  ]);

  // Отмена второй продажи и самого возврата: снова действует первая продажа.
  s = await act("undo", { seq: s.events[0].seq });
  expect(rug().stage).toBe("ready");
  s = await act("undo", { seq: s.events.find((x: any) => x.can_undo && !x.undone).seq });
  expect(rug()).toMatchObject({ stage: "sold", sold_price: 40000 });
  expect(sales()).toMatchObject([{ returned_on: null, return_comment: "" }]);
});

test("план закупки: одно правило на материал, правка, удаление и отмена", async () => {
  let s = await get();
  const yarn_id = s.yarns[0].id,
    glue = s.materials.find((m: any) => m.kind === "glue").id;
  s = await act("plan.add", { yarn_id, min_qty: 2 });
  expect(s.minimums).toMatchObject([{ yarn_id, material_id: null, min_qty: 2, order_qty: null }]);
  expect((await act("plan.add", { yarn_id, min_qty: 5 })).error).toBe("plan_exists");
  expect((await act("plan.add", { material_id: glue, min_qty: -1 })).error).toBe("bad_input");
  expect((await act("plan.add", { material_id: glue, min_qty: 1, order_qty: null })).error).toBe("bad_input");
  s = await act("plan.add", { material_id: glue, min_qty: 1, order_qty: 5 });
  const rule = s.minimums[1];
  s = await act("plan.edit", { rule_id: rule.id, min_qty: 0 });
  expect(s.minimums[1]).toMatchObject({ min_qty: 0, order_qty: null });
  s = await act("plan.remove", { rule_id: rule.id });
  expect(s.minimums).toHaveLength(1);
  s = await act("undo", { seq: s.events[0].seq });
  expect(s.minimums[1]).toMatchObject({ id: rule.id, min_qty: 0 });
});

test("отмена всех действий по одному возвращает пустую базу", async () => {
  let s = await get();
  for (let i = 0; i < 60; i++) {
    const e = s.events.find((x: any) => x.can_undo && !x.undone);
    if (!e) break;
    s = await act("undo", { seq: e.seq });
    expect(s.error).toBeUndefined();
  }
  for (const k of [
    "frames",
    "yarns",
    "skeins",
    "materials",
    "glue_cans",
    "purchases",
    "canvases",
    "rugs",
    "sales",
    "minimums",
  ])
    expect(s[k]).toEqual([]);
  expect((await act("undo", { seq: 1 })).error).toBe("undo_stale");
});
