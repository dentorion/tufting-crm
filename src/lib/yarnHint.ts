// Подсказка к ковру на раме: какая пряжа похожа на цвета макета и сколько её примерно уйдёт. Ничего не записывает.
import { rugArea } from "../../shared/costs";
import { type MockupColor, WHOLE_SHARE } from "../../shared/mockup";
import { sumOf } from "../../shared/sum";
import type { Rug, State, Yarn } from "../../shared/types";
import { type Lab, oklab, parseColor } from "./color";
import { shelfSkeins, skeinsAt, totalGrams } from "./stock";

/** Дальше этого цвет уже не похож. Оттенок важнее светлоты: синий вместо зелёного хуже, чем тёмно-зелёный. */
const SIMILAR = 0.13;
const HUE_WEIGHT = 2;
/** Намного хуже ближайшей пряжу не предлагаем: к белому не нужна молочная, если есть белая. */
const MUCH_WORSE = 0.06;
/** Меньшую разницу не видно: из таких первой идёт та, которой больше. */
const SAME_GAP = 0.02;
/** Чёрный на макетах часто рисуют тёмно-серым. У тёмных цветов без оттенка светлоту ниже порога почти не различаем. */
const DARK = { light: 0.35, chroma: 0.025, weight: 0.3 };

/** Сколько пряжи советуем на один цвет, и сколько из неё той, что есть. */
const MAX_YARNS = 3;
const MAX_IN_STOCK = 2;

/** «Расход на ковёр» задан для ковра 80 × 80 см. */
const NORM_AREA_CM2 = 80 * 80;
/** По стольким своим коврам уже видно настоящий расход. */
const MIN_RUGS = 3;
/** Точнее оценка всё равно не бывает. */
const ROUND_G = 5;

const lightness = ({ l, a, b }: Lab) =>
  l < DARK.light && Math.hypot(a, b) < DARK.chroma ? DARK.light - (DARK.light - l) * DARK.weight : l;
/** Насколько цвета разные для того, кто подбирает пряжу. */
function difference(x: Lab, y: Lab) {
  return Math.hypot(lightness(x) - lightness(y), (x.a - y.a) * HUE_WEIGHT, (x.b - y.b) * HUE_WEIGHT);
}
const labOf = (hex: string) => oklab(parseColor(hex)!);

/** Расход пряжи на см². rugs: по скольким своим коврам посчитан, 0: по «Расходу на ковёр». null: считать не по чему. */
export function yarnRate(s: Pick<State, "rugs" | "skeins" | "rug_norms">): { perCm2: number; rugs: number } | null {
  const made = s.rugs.filter(
    (r) =>
      r.canvas_id &&
      r.area_cm2 &&
      r.yarn_g > 0 &&
      r.stage !== "tufting" &&
      // Испорченный могли не доделать. Тот, что оставили себе, обычный.
      (r.stage !== "scrapped" || r.home_on) &&
      !s.skeins.some((k) => k.rug_id === r.id),
  );
  if (made.length >= MIN_RUGS)
    return { perCm2: sumOf(made, (r) => r.yarn_g) / sumOf(made, rugArea), rugs: made.length };
  const norm = s.rug_norms.find((n) => n.id === "yarn")?.qty;
  return norm ? { perCm2: norm / NORM_AREA_CM2, rugs: 0 } : null;
}

/** shelf_g: лежит на складе. taken_g: уже взято на этот ковёр. missing_g: сколько ещё нужно, null: расход неизвестен. */
export type YarnMatch = { yarn: Yarn; shelf_g: number; taken_g: number; missing_g: number | null };
/** share: доля ковра от 0 до 1. need_g: null, если расход неизвестен. */
export type ColorHint = { hex: string; share: number; need_g: number | null; yarns: YarnMatch[] };

/** Похожая пряжа: сначала та, что есть, потом из списка в «Ещё». В каждой части ближайшая первой. */
function similar(s: State, rug: Rug, hex: string) {
  const color = labOf(hex),
    taken = skeinsAt(s, rug);
  const near = s.yarns
    .map((yarn) => ({
      yarn,
      gap: difference(color, labOf(yarn.hex)),
      shelf_g: totalGrams(shelfSkeins(s, yarn.id)),
      taken_g: totalGrams(taken.filter((k) => k.yarn_id === yarn.id)),
    }))
    .filter((x) => x.gap <= SIMILAR)
    .sort((a, b) => a.gap - b.gap);
  const close = near.filter((x) => x.gap <= near[0].gap + MUCH_WORSE),
    amount = (x: (typeof near)[number]) => x.shelf_g + x.taken_g,
    step = (x: (typeof near)[number]) => Math.round(x.gap / SAME_GAP);
  const has = close
    .filter(amount)
    .sort((a, b) => step(a) - step(b) || amount(b) - amount(a))
    .slice(0, MAX_IN_STOCK);
  // Без названия цвета пряжа в списке обычно только ради старой закупки, и цвет у неё случайный.
  const none = close.filter((x) => !amount(x) && !x.yarn.removed && x.yarn.color_name);
  return [...has, ...none.slice(0, MAX_YARNS - has.length)];
}

/** Цвета ковра с макета и пряжа к ним. Оттенки, к которым ближе всего одна и та же пряжа, идут одной строкой. */
export function yarnHints(s: State, rug: Rug): ColorHint[] {
  const colors: MockupColor[] = JSON.parse(rug.colors ?? "[]"),
    rate = yarnRate(s);
  const rows: { hex: string; share: number; yarns: ReturnType<typeof similar> }[] = [];
  for (const { hex, share } of colors) {
    const yarns = similar(s, rug, hex),
      same = yarns.length > 0 && rows.find((x) => x.yarns[0]?.yarn.id === yarns[0].yarn.id);
    if (same) same.share += share;
    else rows.push({ hex, share, yarns });
  }
  const whole = sumOf(rows, (x) => x.share) || WHOLE_SHARE;
  return rows
    .sort((a, b) => b.share - a.share)
    .map(({ hex, share, yarns }) => {
      const need_g = rate && Math.ceil(((share / whole) * rugArea(rug) * rate.perCm2) / ROUND_G) * ROUND_G;
      return {
        hex,
        share: share / whole,
        need_g,
        yarns: yarns.map(({ yarn, shelf_g, taken_g }) => ({
          ...{ yarn, shelf_g, taken_g },
          missing_g: need_g === null ? null : Math.max(0, need_g - shelf_g - taken_g),
        })),
      };
    });
}
