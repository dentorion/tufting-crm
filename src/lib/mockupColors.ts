// Из каких цветов нарисован ковёр на макете и какую долю занимает каждый. Чистый расчёт по точкам, без экрана.
import { MAX_MOCKUP_COLORS, type MockupColor, WHOLE_SHARE } from "../../shared/mockup";
import { colorCode, type Lab, oklab, type Rgb } from "./color";
import type { Pixels, Shapes } from "./shapes";

/** Оттенки ближе этого в OKLab считаем одним цветом: тени и сжатие картинки не должны давать лишних строк. */
const SAME_COLOR = 0.09;
/** Цвет меньше такой доли ковра не показываем, его площадь делят остальные. */
const MIN_SHARE = 0.02;
/** Точка отличается от соседней сильнее: это сглаженная граница двух цветов, а не свой цвет. */
const BORDER_GAP = 24;
/** Гладких точек меньше такой доли: рисунок весь из мелких деталей или шума, тогда считаем все. */
const MIN_SMOOTH = 0.2;
/** Сначала складываем точки в грубые группы: сравнивать тысячи групп, а не миллионы точек. Столько младших битов канала отбрасываем. */
const DROPPED_BITS = 3;
const CHANNEL_BITS = 8 - DROPPED_BITS;

type Group = { sum: [number, number, number]; count: number };
const middle = ({ sum, count }: Group): Rgb => [sum[0] / count, sum[1] / count, sum[2] / count];
const add = (to: Group, from: Group) => {
  from.sum.forEach((v, i) => (to.sum[i] += v));
  to.count += from.count;
};
const gapOf = (x: Lab, y: Lab) => Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);

/** Точки ковра по группам цвета. smooth: только те, что не на границе цветов. */
function groupsOf({ data, width, height }: Pixels, owner: Shapes["owner"], spots: Set<number>) {
  const all = new Map<number, Group>(),
    smooth = new Map<number, Group>();
  let allCount = 0,
    smoothCount = 0;
  const put = (groups: Map<number, Group>, at: number) => {
    const key =
        ((data[at] >> DROPPED_BITS) << (2 * CHANNEL_BITS)) |
        ((data[at + 1] >> DROPPED_BITS) << CHANNEL_BITS) |
        (data[at + 2] >> DROPPED_BITS),
      group = groups.get(key);
    if (group) {
      for (let i = 0; i < 3; i++) group.sum[i] += data[at + i];
      group.count++;
    } else groups.set(key, { sum: [data[at], data[at + 1], data[at + 2]], count: 1 });
  };
  const differs = (at: number, near: number) =>
    Math.abs(data[at] - data[near]) > BORDER_GAP ||
    Math.abs(data[at + 1] - data[near + 1]) > BORDER_GAP ||
    Math.abs(data[at + 2] - data[near + 2]) > BORDER_GAP;
  for (let p = 0; p < owner.length; p++) {
    if (!spots.has(owner[p])) continue;
    const at = 4 * p,
      x = p % width;
    put(all, at);
    allCount++;
    const isBorder =
      (x > 0 && differs(at, at - 4)) ||
      (x < width - 1 && differs(at, at + 4)) ||
      (p >= width && differs(at, at - 4 * width)) ||
      (p < width * (height - 1) && differs(at, at + 4 * width));
    if (isBorder) continue;
    put(smooth, at);
    smoothCount++;
  }
  return [...(smoothCount >= allCount * MIN_SMOOTH ? smooth : all).values()];
}

/** Цвета ковра, самые большие первыми. spots: номера его мест на картинке с нуля, как в FoundRug. */
export function mockupColors(image: Pixels, owner: Shapes["owner"], spots: number[]): MockupColor[] {
  const colors: (Group & { lab: Lab })[] = [];
  const closest = (lab: Lab, among: typeof colors) =>
    among
      .map((color) => ({ color, gap: gapOf(color.lab, lab) }))
      .reduce((a, b) => (b.gap < a.gap ? b : a), { color: among[0], gap: Infinity });
  // Частые группы собирают вокруг себя похожие.
  for (const group of groupsOf(image, owner, new Set(spots.map((i) => i + 1))).sort((a, b) => b.count - a.count)) {
    const lab = oklab(middle(group)),
      { color, gap } = closest(lab, colors);
    if (gap > SAME_COLOR) colors.push({ sum: [...group.sum], count: group.count, lab });
    else {
      add(color, group);
      color.lab = oklab(middle(color));
    }
  }
  const total = colors.reduce((n, x) => n + x.count, 0);
  const shown = colors
    .sort((a, b) => b.count - a.count)
    .filter((x, i) => i === 0 || (i < MAX_MOCKUP_COLORS && x.count >= total * MIN_SHARE));
  const shownTotal = shown.reduce((n, x) => n + x.count, 0);
  return shown.map((x) => ({
    hex: colorCode(middle(x)),
    share: Math.max(1, Math.round((x.count / shownTotal) * WHOLE_SHARE)),
  }));
}
