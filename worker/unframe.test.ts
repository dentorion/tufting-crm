import { expect, test } from "vitest";
import { act, buy, d, get, YARN } from "./testing";

const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const without = ({ events: _, events_total: __, ...s }: any) => s;
const canvasOf = (s: any, id: string) => s.canvases.find((c: any) => c.id === id);
const stages = (s: any, canvas_id: string) =>
  s.rugs.filter((r: any) => r.canvas_id === canvas_id).map((r: any) => r.stage);

/** Новое полотно на складе, которого хватает на одну натяжку. */
async function freshCanvas(): Promise<string> {
  const s = await buy({ kind: "canvas", name: "Полотно", qty: 10_000, total: 0 });
  return s.materials.find((m: any) => m.name === "Полотно" && m.qty >= 10_000).id;
}

let number = 500;
async function onFrame(...names: string[]) {
  const material_id = await freshCanvas(),
    name = `Рама ${++number}`;
  let s = await act("frame.add", { name, width_cm: 100, length_cm: 100, work_w_cm: 90, work_l_cm: 90 });
  const frame_id = s.frames.find((f: any) => f.name === name).id;
  s = await act("canvas.stretch", { frame_id, number, date: d, material_id });
  const canvas_id = s.canvases.find((c: any) => c.number === number).id;
  for (const n of names) s = await act("rug.add", { canvas_id, name: n, width_cm: 40, length_cm: 40 });
  return { canvas_id, frame_id, rugs: s.rugs.filter((r: any) => r.canvas_id === canvas_id) };
}

test("путь: набивается → проклеен → ждут стрижку, каждый шаг отменяется", async () => {
  await buy({ kind: "glue", name: "Клей", qty: 1, can_g: 5000, total: 5000 });
  let s = await buy({ ...YARN, qty: 2, total: 2000 });
  const { canvas_id, rugs } = await onFrame("Луна", "Без пряжи"),
    glue = (before_g: number, after_g: number) =>
      act("canvas.glue", { canvas_id, cans: [{ can_id: s.glue_cans[0].id, before_g, after_g }] });
  const own = (await act("status.add", { stage: "tufted", name: "Второй слой" })).statuses.at(-1);
  await act("skein.take", { rug_id: rugs[0].id, skein_ids: [s.skeins[0].id] });

  // Пока пряжа числится за ковром, ни клеить, ни снимать нельзя.
  expect((await glue(5300, 4800)).error).toBe("return_yarn_all");
  for (const extra of [{}, { no_weight: true }])
    expect((await act("canvas.unframe", { canvas_id, ...extra })).error).toBe("return_yarn_all");
  await act("skein.back", { rug_id: rugs[0].id, skeins: [{ skein_id: s.skeins[0].id, weight_g: 60 }] });

  // Ковёр, на который пряжу не брали, проклейке не мешает.
  const tufting = await get();
  const glued = await glue(5300, 4800);
  expect(stages(glued, canvas_id)).toEqual(["tufted", "tufted"]);
  expect(canvasOf(glued, canvas_id)).toMatchObject({ stage: "tufting", glue_g: 500, ended: null });
  expect(without(await undo())).toEqual(without(tufting));
  await glue(5300, 4800);

  // Второй слой прибавляется, свой статус ковра остаётся.
  const marked = await act("rug.status", { rug_id: rugs[0].id, status_id: own.id });
  s = await glue(4800, 4600);
  expect(canvasOf(s, canvas_id).glue_g).toBe(700);
  expect(s.materials.find((m: any) => m.name === "Клей").qty).toBe(4300);
  expect(s.rugs.find((r: any) => r.id === rugs[0].id)).toMatchObject({ stage: "tufted", status_id: own.id });
  expect(without(await undo())).toEqual(without(marked));

  // Клей уже записан: снятие с рамы его второй раз не принимает и не списывает.
  const cans = [{ can_id: s.glue_cans[0].id, before_g: 4800, after_g: 4600 }];
  for (const extra of [{ cans }, { no_weight: true }])
    expect((await act("canvas.unframe", { canvas_id, ...extra })).error).toBe("glue_recorded");
  s = await act("canvas.unframe", { canvas_id });
  expect(s.materials).toEqual(marked.materials);
  expect(stages(s, canvas_id)).toEqual(["wait_shear", "wait_shear"]);
  expect(canvasOf(s, canvas_id)).toMatchObject({
    stage: "glued",
    glue_g: 500,
    ended: { type: "canvas.unframe", user: "Тест" },
  });
  expect(without(await undo())).toEqual(without(marked));
});

test("снять с рамы без веса клея можно только по явному выбору и ничего не списывает", async () => {
  const { canvas_id, frame_id } = await onFrame("Быстрый"),
    before = await get();
  expect((await act("canvas.unframe", { canvas_id })).error).toBe("bad_input");
  expect((await act("canvas.unframe", { canvas_id, no_weight: 1 })).error).toBe("bad_input");
  const cans = [{ can_id: before.glue_cans[0].id, before_g: 4800, after_g: 4700 }];
  expect((await act("canvas.unframe", { canvas_id, no_weight: true, cans })).error).toBe("bad_input");
  const s = await act("canvas.unframe", { canvas_id, no_weight: true });
  expect(canvasOf(s, canvas_id)).toMatchObject({ stage: "glued", glue_g: 0 });
  expect(s.events[0].data).toMatchObject({ no_weight: true, count: 1 });
  expect(s.materials).toEqual(before.materials);
  // Рама свободна: на неё можно натянуть следующее полотно.
  const material_id = await freshCanvas();
  const next = await act("canvas.stretch", { frame_id, number: ++number, date: d, material_id });
  expect(next.error).toBeUndefined();

  // Пустое полотно не клеят и не снимают как готовое.
  const empty = next.canvases.find((c: any) => c.number === number).id;
  expect((await act("canvas.unframe", { canvas_id: empty, no_weight: true })).error).toBe("no_rugs");
  expect((await act("canvas.glue", { canvas_id: empty, cans: [] })).error).toBe("no_rugs");
});

test("архив знает, чем закончилось полотно, и забывает об этом после отмены", async () => {
  const ended = async (id: string) => canvasOf(await get(), id).ended;
  const torn = await onFrame("Порванный"),
    empty = await onFrame(),
    done = await onFrame("Готовый");
  expect(await ended(torn.canvas_id)).toBeNull();
  await act("canvas.tear", { canvas_id: torn.canvas_id });
  expect(await ended(torn.canvas_id)).toMatchObject({ type: "canvas.tear", user: "Тест" });
  await undo();
  expect(await ended(torn.canvas_id)).toBeNull();
  await act("canvas.tear", { canvas_id: torn.canvas_id });

  await act("frame.remove", { frame_id: empty.frame_id, canvas_id: empty.canvas_id });
  expect((await ended(empty.canvas_id)).type).toBe("frame.remove");

  // Раму удалили уже после работы: в архиве остаются и её имя, и снятие, а не удаление.
  await act("canvas.unframe", { canvas_id: done.canvas_id, no_weight: true });
  const s = await act("frame.remove", { frame_id: done.frame_id });
  expect(s.frames.find((f: any) => f.id === done.frame_id)).toMatchObject({ removed: 1, name: expect.any(String) });
  expect((await ended(done.canvas_id)).type).toBe("canvas.unframe");
  expect((await ended(done.canvas_id)).at).toMatch(/^\d{4}-\d\d-\d\dT/);
});

test("полотно отметили проклеенным без веса, вес дописали позже", async () => {
  const { canvas_id, rugs } = await onFrame("Без веса"),
    before = await get(),
    can = before.glue_cans[0],
    before_g = can.left_g + can.tare_g,
    cans = [{ can_id: can.id, before_g, after_g: before_g - 100 }];
  expect((await act("canvas.glue", { canvas_id })).error).toBe("bad_input");
  expect((await act("canvas.glue", { canvas_id, no_weight: true, cans })).error).toBe("bad_input");
  const glued = await act("canvas.glue", { canvas_id, no_weight: true });
  expect(stages(glued, canvas_id)).toEqual(["tufted"]);
  expect(canvasOf(glued, canvas_id)).toMatchObject({ stage: "tufting", glue_g: 0 });
  expect(glued.materials).toEqual(before.materials);

  // Проклеенное полотно закрыто для работы, даже если вес не записан.
  const late = { canvas_id, name: "Поздний", width_cm: 10, length_cm: 10 };
  expect((await act("rug.add", late)).error).toBe("already_glued");
  const skein_ids = [(await buy({ ...YARN, qty: 1, total: 0 })).skeins.at(-1).id];
  expect((await act("skein.take", { rug_id: rugs[0].id, skein_ids })).error).toBe("wrong_stage");
  await undo();
  expect((await act("canvas.glue", { canvas_id, no_weight: true })).error).toBe("already_glued");
  expect((await act("canvas.unframe", { canvas_id })).error).toBe("bad_input");

  // Вес дописали: при снятии его больше не спрашивают.
  const weighed = await act("canvas.glue", { canvas_id, cans });
  expect(canvasOf(weighed, canvas_id).glue_g).toBe(100);
  expect(weighed.events[0].data).toMatchObject({ grams: 100, more: true });
  expect(canvasOf(await act("canvas.unframe", { canvas_id }), canvas_id)).toMatchObject({
    stage: "glued",
    glue_g: 100,
  });
  expect(without(await undo())).toEqual(without(weighed));
  expect(without(await undo())).toEqual(without(glued));

  // Не дописали: вес спросит само снятие с рамы.
  const s = await act("canvas.unframe", { canvas_id, cans });
  expect(canvasOf(s, canvas_id)).toMatchObject({ stage: "glued", glue_g: 100 });
  expect(without(await undo())).toEqual(without(glued));
  expect(without(await undo())).toEqual(without(before));
});

test("два ковра на полотне: клеить нельзя, пока пряжа есть хоть у одного, на проклеенный её не взять", async () => {
  const { canvas_id, rugs } = await onFrame("Первый", "Второй");
  let s = await buy({ ...YARN, color: "Для двух", qty: 2, total: 2000 });
  const yarn_id = s.yarns.find((y: any) => y.color === "Для двух").id,
    skeins = s.skeins.filter((k: any) => k.yarn_id === yarn_id);
  for (const [i, rug] of rugs.entries()) await act("skein.take", { rug_id: rug.id, skein_ids: [skeins[i].id] });

  const give = (rug: any) =>
      act("skein.return", { rug_id: rug.id, yarns: [{ yarn_id, full_g: 100, whole: 0, left: [40] }] }),
    refused = async () => {
      for (const step of ["canvas.glue", "canvas.unframe"])
        expect((await act(step, { canvas_id, no_weight: true })).error).toBe("return_yarn_all");
    };
  await refused();
  await give(rugs[0]);
  await refused();
  await give(rugs[1]);
  s = await act("canvas.glue", { canvas_id, no_weight: true });
  expect(stages(s, canvas_id)).toEqual(["tufted", "tufted"]);
  expect((await act("skein.take", { rug_id: rugs[0].id, skein_ids: [skeins[0].id] })).error).toBe("wrong_stage");
});
