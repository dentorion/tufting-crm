import { expect, test } from "vitest";
import { costOfRug } from "../shared/costs";
import { act, app, buy, d, env, get, user, YARN } from "./testing";

const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const without = ({ events: _, events_total: __, ...s }: any) => s;

let number = 700;
async function canvasOnFrame() {
  let s = await buy({ kind: "canvas", name: `Полотно ${++number}`, qty: 10_000, total: 1_823 });
  const material_id = s.materials.find((m: any) => m.name === `Полотно ${number}`).id;
  s = await act("frame.add", { name: `Рама ${number}`, width_cm: 100, length_cm: 100, work_w_cm: 80, work_l_cm: 80 });
  const frame_id = s.frames.find((f: any) => f.name === `Рама ${number}`).id;
  s = await act("canvas.stretch", { frame_id, number, date: d, material_id });
  return s.canvases.find((c: any) => c.number === number).id;
}
const rugsOn = (s: any, id: string) => s.rugs.filter((r: any) => r.canvas_id === id);
const found = (name: string, area_cm2: number, more: object = {}) => ({
  ...{ name, width_cm: 60, length_cm: 40, area_cm2 },
  ...more,
});
const costs = (s: any, rug_id: string): any => {
  const { lines, missing } = costOfRug(
    s,
    s.rugs.find((r: any) => r.id === rug_id),
  )!;
  return { ...Object.fromEntries(lines.map((x) => [x.kind, x.cost])), missing };
};

test("ковры с макета: новые добавляются, прежний получает размеры, всё отменяется одним шагом", async () => {
  const canvas_id = await canvasOnFrame();
  const before = await act("rug.add", { canvas_id, name: "Луна", width_cm: 10, length_cm: 10 }),
    [moon] = rugsOn(before, canvas_id);
  const s = await act("canvas.areas", {
    canvas_id,
    rugs: [found("Луна", 1500, { rug_id: moon.id }), found("Кот", 500)],
  });
  expect(rugsOn(s, canvas_id)).toMatchObject([
    { id: moon.id, name: "Луна", width_cm: 60, length_cm: 40, area_cm2: 1500 },
    { name: "Кот", area_cm2: 500, stage: "tufting" },
  ]);
  expect(s.events[0]).toMatchObject({ type: "canvas.areas", data: { number, count: 2 } });
  expect(without(await undo())).toEqual(without(before));

  for (const [rugs, error] of [
    [[found("Кот", 2401)], "area_too_big"],
    [[found("Кот", 500, { width_cm: 81 })], "rug_too_big"],
    [[found("Кот", 500, { area_cm2: null })], "bad_input"],
    [[found("Кот", 500, { rug_id: "чужой" })], "not_found"],
    [[], "bad_input"],
  ])
    expect((await act("canvas.areas", { canvas_id, rugs })).error).toBe(error);
});

test("цвета с макета хранятся у ковра, а без них прежние стираются", async () => {
  const canvas_id = await canvasOnFrame(),
    colors = [
      { hex: "#C8202F", share: 700 },
      { hex: "#333333", share: 300 },
    ];
  let s = await act("canvas.areas", { canvas_id, rugs: [found("Луна", 1500, { colors })] });
  const [{ id: rug_id, colors: saved }] = rugsOn(s, canvas_id);
  expect(JSON.parse(saved)).toEqual(colors);
  for (const wrong of [
    "красный",
    [{ hex: "красный", share: 1 }],
    [{ hex: "#C8202F", share: 0 }],
    [colors[0], colors[0]],
  ])
    expect(
      (await act("canvas.areas", { canvas_id, rugs: [found("Луна", 1500, { rug_id, colors: wrong })] })).error,
    ).toBe("bad_input");
  s = await act("canvas.areas", { canvas_id, rugs: [found("Луна", 1500, { rug_id })] });
  expect(rugsOn(s, canvas_id)[0].colors).toBe(null);
});

test("путь: доли полотна, клей по норме, баллон вместе с тканью, исправление площади", async () => {
  await buy({ kind: "glue", name: "Клей", qty: 1, can_g: 1_000, total: 1_376 });
  await buy({ kind: "spray", name: "Спрей", qty: 100, total: 1_100 });
  let s = await buy({ kind: "backing", name: "Ткань", qty: 20_000, total: 3_504 });
  const backing_id = s.materials.find((m: any) => m.name === "Ткань").id;
  await buy({ ...YARN, qty: 1, total: 1_000 });
  await act("norms.save", { glue: 1_000, spray: 100 });
  const canvas_id = await canvasOnFrame();
  s = await act("canvas.areas", { canvas_id, rugs: [found("Большой", 1500), found("Малый", 500)] });
  const [big, small] = rugsOn(s, canvas_id).map((r: any) => r.id);
  expect(costs(s, big)).toEqual({ canvas: 1367, spray: 825, missing: ["yarn", "glue", "backing"] });
  expect(costs(s, small).spray).toBe(275);
  // На раме баллон считается по нынешней цене: закупка подешевле её меняет.
  s = await buy({ kind: "spray", name: "Спрей", qty: 100, total: 900 });
  expect(costs(s, big).spray).toBe(750);

  s = await act("canvas.unframe", { canvas_id, no_weight: true });
  expect(costs(s, big)).toMatchObject({ canvas: 1367, glue: 1032 });
  // Новая закупка закреплённую норму не меняет, а новых ковров на снятом полотне не бывает.
  await buy({ kind: "spray", name: "Спрей", qty: 100, total: 9_000 });
  s = await buy({ kind: "glue", name: "Клей", qty: 1, can_g: 1_000, total: 9_000 });
  expect(costs(s, big)).toMatchObject({ glue: 1032, spray: 750 });
  expect((await act("canvas.areas", { canvas_id, rugs: [found("Третий", 100)] })).error).toBe("wrong_stage");

  const spray = s.materials.find((m: any) => m.name === "Спрей").qty,
    before = s;
  s = await act("rug.finish", { rug_id: big, has_backing: true, backing_id, backing_w: 64, backing_l: 44 });
  expect(costs(s, big)).toEqual({ canvas: 1367, glue: 1032, backing: 493, spray: 750, missing: ["yarn"] });
  expect(s.materials.find((m: any) => m.name === "Спрей").qty).toBe(spray);
  expect(without(await undo())).toEqual(without(before));

  // Ручное списание банки в себестоимость не попадает.
  s = await act("spray.empty", { material_id: s.materials.find((m: any) => m.name === "Спрей").id });
  expect(costs(s, small)).toMatchObject({ spray: 250, missing: ["yarn", "backing"] });

  // Испорченный ковёр свою долю уносит с собой.
  s = await act("rug.spoil", { rug_id: small, comment: "" });
  expect(costs(s, big).canvas).toBe(1367);

  // Название долю не трогает, площадь меняет, и это видно в истории.
  const edit = (more: object) =>
    act("rug.edit", { rug_id: big, name: "Большой 2", width_cm: 60, length_cm: 40, ...more });
  s = await edit({});
  expect(s.rugs.find((r: any) => r.id === big).area_cm2).toBe(1500);
  expect(s.events[0].data.area_cm2).toBeUndefined();
  s = await edit({ area_cm2: 1000 });
  expect([costs(s, big).canvas, s.events[0].data.area_cm2]).toEqual([1215, 1000]);
  expect(costs(await undo(), big).canvas).toBe(1367);
  expect((await edit({ length_cm: 20 })).error).toBe("area_too_big");
});

test("макет помнит, отзеркалили ли его, а с новым макетом места ковров забываются до отмены", async () => {
  const canvas_id = await canvasOnFrame(),
    spots = [{ x: 50_000, y: 20_000, size: 300_000 }];
  const load = async (mirrored: number): Promise<any> => {
    const body = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]),
      init = { method: "POST", headers: { "x-user": user }, body };
    return (await app.request(`/api/canvases/${canvas_id}/mockup?mirrored=${mirrored}`, init, env)).json();
  };
  const flag = (s: any) => s.canvases.find((c: any) => c.id === canvas_id).mockup_mirrored;
  expect(flag(await load(1))).toBe(1);
  const before = await act("canvas.areas", { canvas_id, rugs: [found("Луна", 1500, { spots })] });
  expect(JSON.parse(rugsOn(before, canvas_id)[0].spots)).toEqual(spots);
  const s = await load(0);
  expect([flag(s), rugsOn(s, canvas_id)[0].spots]).toEqual([0, null]);
  expect(without(await undo())).toEqual(without(before));
  expect(flag(await act("canvas.mockup_remove", { canvas_id }))).toBe(null);
  const [{ id: rug_id }] = rugsOn(before, canvas_id),
    wrong = { canvas_id, rugs: [found("Луна", 1500, { rug_id, spots: [{ x: -1, y: 0, size: 1 }] })] };
  expect((await act("canvas.areas", wrong)).error).toBe("bad_input");
});
