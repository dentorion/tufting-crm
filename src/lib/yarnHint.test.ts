import { expect, test } from "vitest";
import type { Rug, State } from "../../shared/types";
import { mockupColors } from "./mockupColors";
import { yarnHints, yarnRate } from "./yarnHint";

type Color = [number, number, number];
const RED: Color = [200, 32, 47],
  BLUE: Color = [36, 86, 168],
  SIDE = 100;
/** Квадрат 100 × 100: цвет каждой точки задаёт функция. Ковёр под номером 1 занимает всё, кроме нижних десяти рядов. */
function picture(colorAt: (x: number, y: number) => Color) {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4),
    owner = new Uint16Array(SIDE * SIDE);
  for (let p = 0; p < owner.length; p++) {
    data.set([...colorAt(p % SIDE, Math.floor(p / SIDE)), 255], 4 * p);
    owner[p] = p < SIDE * 90 ? 1 : 0;
  }
  return { image: { data, width: SIDE, height: SIDE }, owner };
}
const colorsOf = (colorAt: (x: number, y: number) => Color) => {
  const { image, owner } = picture(colorAt);
  return mockupColors(image, owner, [0]);
};

test("цвета макета: доли, близкие оттенки вместе, без границ, мелочи и чужих точек", () => {
  const mix = RED.map((v, i) => (v + BLUE[i]) / 2) as Color;
  const colors = colorsOf((x, y) => {
    if (y >= 90) return [0, 255, 0];
    if (x === 0 && y < 60) return [255, 255, 0];
    if (x === 70) return mix;
    return x < 70 ? RED : (RED.map((_, i) => BLUE[i] + (y % 2) * 8) as Color);
  });
  expect(colors).toEqual([
    { hex: "#C8202F", share: expect.closeTo(700, -2) },
    { hex: expect.stringMatching(/^#2[0-9A-F]5[0-9A-F]A/), share: expect.closeTo(300, -2) },
  ]);
  expect(colors[0].share + colors[1].share).toBe(1000);
  // Весь рисунок из мелких деталей: гладких точек нет, но цвета всё равно видны.
  expect(colorsOf((x, y) => ((x + y) % 2 ? RED : BLUE))).toHaveLength(2);
});

const yarn = (id: string, hex: string, more = {}) => ({
  ...{ id, hex, brand: "Фирма", model: "Модель", color: id, color_name: id, removed: 0 },
  ...more,
});
const YARNS = [
  yarn("черный", "#1f1e21"),
  yarn("серый", "#96979a"),
  yarn("синий", "#1c2c5a"),
  yarn("бордовый", "#6e1a2b"),
  yarn("красный", "#c8202f"),
];
const skein = (yarn_id: string, weight_g: number, rug_id: string | null = null) => ({
  ...{ id: `${yarn_id}${weight_g}`, yarn_id, weight_g, full_g: 100, rug_id, state: rug_id ? "rug" : "shelf" },
});
const state = (more: object) =>
  ({ yarns: YARNS, skeins: [], rugs: [], rug_norms: [{ id: "yarn", qty: 1600 }], ...more }) as unknown as State;
const rug = (colors: [hex: string, share: number][]) =>
  ({ id: "r", area_cm2: 1000, colors: JSON.stringify(colors.map(([hex, share]) => ({ hex, share }))) }) as Rug;
const bestFor = (hex: string) => yarnHints(state({}), rug([[hex, 1000]]))[0].yarns[0]?.yarn.id;

test("тёмно-серый на макете это чёрная пряжа, а серый, тёмно-синий и бордовый остаются собой", () => {
  expect(["#333333", "#000000", "#2b2b2b"].map(bestFor)).toEqual(["черный", "черный", "черный"]);
  expect(["#8c8c8c", "#1b2550", "#701828"].map(bestFor)).toEqual(["серый", "синий", "бордовый"]);
  // Далёкий цвет не предлагаем.
  expect(["#666666", "#00ff00"].map(bestFor)).toEqual([undefined, undefined]);
});

test("граммы по норме, остаток, взятое на ковёр, сначала то, что есть", () => {
  const s = state({ skeins: [skein("черный", 60), skein("черный", 40, "r"), skein("красный", 20)] });
  // 1600 г на 80 × 80 это 0,25 г на см².
  const hints = yarnHints(
    s,
    rug([
      ["#c8202f", 400],
      ["#333333", 300],
      ["#111111", 100],
      ["#00ff00", 200],
    ]),
  );
  expect(hints).toMatchObject([
    { share: 0.4, need_g: 100, yarns: [{ yarn: { id: "красный" }, shelf_g: 20, taken_g: 0, missing_g: 80 }] },
    { share: 0.4, need_g: 100, yarns: [{ yarn: { id: "черный" }, shelf_g: 60, taken_g: 40, missing_g: 0 }] },
    { share: 0.2, need_g: 50, yarns: [] },
  ]);
  const twins = [yarn("нет", "#c8202f"), yarn("есть", "#c02535"), yarn("убрана", "#c8202f", { removed: 1 })];
  const [red] = yarnHints(state({ yarns: twins, skeins: [skein("есть", 50)] }), rug([["#c8202f", 1000]]));
  expect(red.yarns.map((x) => x.yarn.id)).toEqual(["есть", "нет"]);
  // Одинаковый цвет: первой та, которой больше. Заметно хуже ближайшей не предлагаем.
  const whites = [yarn("мало", "#fbfbf8"), yarn("много", "#fbfbf8"), yarn("молочный", "#f4ead6")],
    skeins = [skein("мало", 10), skein("много", 90), skein("молочный", 100)];
  const [white] = yarnHints(state({ yarns: whites, skeins }), rug([["#ffffff", 1000]]));
  expect(white.yarns.map((x) => x.yarn.id)).toEqual(["много", "мало"]);
  expect(yarnHints(state({ rug_norms: [] }), rug([["#c8202f", 1000]]))[0]).toMatchObject({
    need_g: null,
    yarns: [{ missing_g: null }],
  });
});

test("расход на см²: с трёх своих ковров настоящий, до этого по норме", () => {
  const made = (id: string, yarn_g: number, more = {}) => ({
    ...{ id, canvas_id: "c", area_cm2: 1000, yarn_g, stage: "ready", home_on: null },
    ...more,
  });
  const rugs = [made("1", 200), made("2", 300), made("3", 400)];
  expect(yarnRate(state({ rugs }))).toEqual({ perCm2: 0.3, rugs: 3 });
  for (const unfit of [
    { stage: "tufting" },
    { stage: "scrapped" },
    { area_cm2: null },
    { canvas_id: null },
    { yarn_g: 0 },
  ])
    expect(yarnRate(state({ rugs: [...rugs.slice(1), made("1", 200, unfit)] }))).toEqual({ perCm2: 0.25, rugs: 0 });
  expect(yarnRate(state({ rugs, skeins: [skein("черный", 50, "1")] }))?.rugs).toBe(0);
  expect(yarnRate(state({ rug_norms: [] }))).toBe(null);
});
