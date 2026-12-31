import { expect, test } from "vitest";
import { costOfRug, splitByArea } from "./costs";
import type { Rug, State } from "./types";

test("части по площади в сумме дают целое до гроша", () => {
  expect(splitByArea(1823, [1413, 1114])).toEqual([1019, 804]);
  expect(splitByArea(1000, [6400])).toEqual([1000]);
  expect(splitByArea(0, [1, 2])).toEqual([0, 0]);
  for (const total of [1, 7, 100, 1823, 99_999])
    for (const areas of [
      [1, 1, 1],
      [1434, 1360, 523, 521, 503, 475],
      [6399, 1],
    ]) {
      const parts = splitByArea(total, areas);
      expect(parts.reduce((a, b) => a + b)).toBe(total);
      expect(Math.min(...parts)).toBeGreaterThanOrEqual(0);
    }
});

const rug = (id: string, area_cm2: number | null, more: object = {}) => ({
  ...{ id, canvas_id: "c", area_cm2, width_cm: 40, length_cm: 50, stage: "tufting", has_backing: 0 },
  ...more,
});
const off = (material_id: string | null, qty: number, cost: number, link: object) => ({
  ...{ material_id, qty, cost, yarn_id: material_id ? null : "y", rug_id: null, canvas_id: null },
  ...link,
});
const state = (rugs: object[], writeoffs: object[], canvas: object = {}) =>
  ({
    rugs,
    writeoffs: [off("canvas", 10_000, 1_823, { canvas_id: "c" }), ...writeoffs],
    purchases: [],
    rug_norms: [],
    canvases: [{ id: "c", glue_cost: null, spray_cost: null, ...canvas }],
    materials: ["canvas", "glue", "backing", "stick"].map((kind) => ({ id: kind, kind })),
  }) as unknown as State;
const of = (s: State, id: string) => {
  const { lines, missing } = costOfRug(s, s.rugs.find((r) => r.id === id) as Rug)!;
  return { costs: Object.fromEntries(lines.map((x) => [x.kind, x.cost])), missing, lines };
};

test("себестоимость растёт по шагам и говорит, чего в ней нет", () => {
  const start = state([rug("a", 1500), rug("b", 500)], []);
  // Нормы и цены спрея нет.
  expect(of(start, "a")).toMatchObject({ costs: { canvas: 1367 }, missing: ["yarn", "glue", "spray", "backing"] });

  const used = [off(null, 300, 3_000, { rug_id: "a" }), off("glue", 1_000, 1_376, { canvas_id: "c" })];
  const done = state(
    [rug("a", 1500, { stage: "ready", has_backing: 1, scrap_backing: 1 }), rug("b", 500, { stage: "ready" })],
    used,
    {
      spray_cost: 1_100,
    },
  );
  expect(of(done, "a")).toMatchObject({
    costs: { canvas: 1367, yarn: 3_000, glue: 1032, spray: 825, backing: 0 },
    missing: [],
  });
  // Баллон общий: от ткани он не зависит.
  expect(of(done, "b")).toMatchObject({ costs: { canvas: 456, glue: 344, spray: 275 }, missing: ["yarn", "backing"] });
});

test("испорченный ковёр держит свою долю, один ковёр получает всё", () => {
  const spoiled = state([rug("a", 1500), rug("b", 500, { stage: "scrapped" })], []);
  expect(of(spoiled, "a").costs).toEqual({ canvas: 1367 });
  expect(of(spoiled, "b").missing).not.toContain("backing");
  expect(of(state([rug("a", null)], []), "a").lines).toEqual([
    { kind: "canvas", qty: 10_000, cost: 1_823, isApprox: false },
  ]);
});

test("примерно: площадь по габаритам и клей по норме", () => {
  const s = state([rug("a", 1000), rug("b", null)], [], { glue_cost: 900 });
  expect(of(s, "a").lines).toEqual([
    { kind: "canvas", qty: 3_333, cost: 608, isApprox: true },
    { kind: "glue", qty: null, cost: 300, isApprox: true },
  ]);
});

test("у ковра без полотна такой себестоимости нет", () => {
  const s = state([rug("a", null, { canvas_id: null })], []);
  expect(costOfRug(s, s.rugs[0])).toBeNull();
});
