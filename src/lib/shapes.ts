// Ковры на картинке макета: где фон, где ковры и сколько каждый занимает. Чистый расчёт по точкам, без экрана.

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
type Rgb = readonly [number, number, number];
/** grid: во сколько раз линии сетки темнее фона. Сетка полупрозрачная, поэтому на фоне это всегда один цвет. 1: сетки нет. */
export type Background = { color: Rgb; grid: number };
/** Прямоугольник в точках, правый и нижний край входят. */
type Box = { left: number; right: number; top: number; bottom: number };
export type Shape = { pixels: number; box: Box };
/** owner: для каждой точки номер ковра с единицы, 0 это фон и мусор. */
export type Shapes = { shapes: Shape[]; owner: Uint16Array<ArrayBuffer> };
type SizeCm = { width: number; length: number };

/** Насколько цвет точки может отличаться от фона: сжатие в JPEG немного меняет цвета. */
export const TOLERANCE = { min: 4, usual: 20, max: 60 };
/** Пятно меньше этой доли картинки не ковёр: на макете 80 × 80 это 5 см². */
const MIN_SHARE = 1 / 1280;
/** Ряд точек короче не расширяет ковёр: так к краю прилипают обрывки сетки. */
const MIN_ROW_SHARE = 1 / 250;
/** Фон ищем у краёв картинки: в середине ковров больше. */
const EDGE_SHARE = 0.1;
/** Такую долю картинки вокруг точки закрывает палец. */
const FINGER_SHARE = 1 / 100;
/** Похожие цвета считаем вместе, по столько оттенков в канале. */
const SHADES = 8;
/** Насколько темнее бывает сетка. */
const GRIDS = Array.from({ length: 12 }, (_, i) => 0.3 + i * 0.05);
/** Линии занимают хотя бы такую долю от своего фона, иначе это случайный похожий цвет. */
const MIN_GRID_SHARE = 0.04;
/** У чёрного нет цвета темнее, парную сетку по нему не узнать. */
const DARKEST = 80;
const CANDIDATES = 40;

const at = ({ data }: Pixels, p: number): Rgb => [data[4 * p], data[4 * p + 1], data[4 * p + 2]];
const farthest = (a: Rgb, b: Rgb) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
const darker = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

type Colors = { color: Rgb; count: number }[];
/** Цвета части картинки, частые первыми: средний цвет группы и сколько в ней точек. */
function colorsOf(image: Pixels, isIn: (x: number, y: number) => boolean): Colors {
  const { width, height } = image,
    groups = new Map<number, { sum: [number, number, number]; count: number }>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!isIn(x, y)) continue;
      const [r, g, b] = at(image, y * width + x),
        key = ((r / SHADES) << 16) | ((g / SHADES) << 8) | (b / SHADES),
        group = groups.get(key) ?? { sum: [0, 0, 0], count: 0 };
      group.sum[0] += r;
      group.sum[1] += g;
      group.sum[2] += b;
      group.count++;
      groups.set(key, group);
    }
  return [...groups.values()]
    .map(({ sum, count }) => ({ color: [sum[0] / count, sum[1] / count, sum[2] / count] as Rgb, count }))
    .sort((a, b) => b.count - a.count);
}

function edgeColors(image: Pixels): Colors {
  const { width, height } = image,
    edge = Math.max(1, Math.round(Math.min(width, height) * EDGE_SHARE));
  return colorsOf(image, (x, y) => Math.min(x, y, width - 1 - x, height - 1 - y) < edge);
}

/** Насколько темнее фона его сетка и сколько в ней точек. */
function gridOf(colors: Colors, { color, count }: Colors[number]) {
  let best = { grid: 1, lines: 0 };
  if (Math.max(...color) < DARKEST) return best;
  for (const grid of GRIDS) {
    const line = darker(color, grid),
      lines = colors.reduce((n, x) => n + (farthest(x.color, line) <= SHADES ? x.count : 0), 0);
    if (lines > best.lines) best = { grid, lines };
  }
  return best.lines >= count * MIN_GRID_SHARE ? best : { grid: 1, lines: 0 };
}

/** Узнаёт фон сам. Цвет, у которого есть сетка, важнее самого частого: чёрного на макете бывает больше, чем фона. */
export function findBackground(image: Pixels): Background {
  const colors = edgeColors(image),
    [most] = colors;
  const withGrid = colors
    .slice(0, CANDIDATES)
    .map((x) => ({ ...x, ...gridOf(colors, x) }))
    // Линий много меньше, чем фона: случайная пара цветов ковра на такое не похожа.
    .map((x) => ({ ...x, score: Math.min(x.count, x.lines / MIN_GRID_SHARE) }))
    .sort((a, b) => b.score - a.score)[0];
  return withGrid.score > 0 ? { color: withGrid.color, grid: withGrid.grid } : { color: most.color, grid: 1 };
}

/** Фон, который показал человек: самый частый цвет под пальцем. В одну точку легко попасть линией сетки. */
export function backgroundAt(image: Pixels, x: number, y: number): Background {
  const finger = Math.max(1, Math.round(Math.max(image.width, image.height) * FINGER_SHARE)),
    [{ color }] = colorsOf(image, (px, py) => Math.max(Math.abs(px - x), Math.abs(py - y)) <= finger),
    colors = edgeColors(image),
    count = colors.reduce((n, c) => n + (farthest(c.color, color) <= SHADES ? c.count : 0), 0);
  return { color, grid: gridOf(colors, { color, count }).grid };
}

/** Точка цвета фона, его сетки или размытого края между ними. */
function backgroundTest(image: Pixels, { color, grid }: Background, tolerance: number) {
  const line = darker(color, grid),
    step = line.map((v, i) => v - color[i]),
    length = step.reduce((n, v) => n + v * v, 0);
  return (p: number) => {
    const c = at(image, p),
      along = length && (c[0] - color[0]) * step[0] + (c[1] - color[1]) * step[1] + (c[2] - color[2]) * step[2],
      k = length ? Math.min(1, Math.max(0, along / length)) : 0;
    for (let i = 0; i < 3; i++) if (Math.abs(c[i] - color[i] - step[i] * k) > tolerance) return false;
    return true;
  };
}

/** Находит ковры. Фоном считаем только то, что связано с краем картинки: такой же цвет внутри ковра это ковёр. */
export function findShapes(image: Pixels, background: Background, tolerance = TOLERANCE.usual): Shapes {
  const { width, height } = image,
    size = width * height,
    isBackground = backgroundTest(image, background, tolerance);
  const NONE = 0xffff,
    owner = new Uint16Array(size).fill(NONE),
    queue = new Int32Array(size);
  /** Красит связанные точки, начиная с from, и отдаёт, сколько их. Сами точки остаются в начале queue. */
  const paint = (from: number, id: number, isOurs: (p: number) => boolean) => {
    let count = 1;
    queue[0] = from;
    owner[from] = id;
    const visit = (p: number) => {
      if (owner[p] !== NONE || !isOurs(p)) return;
      owner[p] = id;
      queue[count++] = p;
    };
    for (let i = 0; i < count; i++) {
      const p = queue[i],
        x = p % width;
      if (x > 0) visit(p - 1);
      if (x < width - 1) visit(p + 1);
      if (p >= width) visit(p - width);
      if (p < size - width) visit(p + width);
    }
    return count;
  };
  const start = (p: number) => {
    if (owner[p] === NONE && isBackground(p)) paint(p, 0, isBackground);
  };
  for (let x = 0; x < width; x++) [x, size - width + x].forEach(start);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(start);

  const shapes: Shape[] = [];
  for (let p = 0; p < size; p++) {
    if (owner[p] !== NONE) continue;
    const pixels = paint(p, shapes.length + 1, () => true);
    if (pixels >= size * MIN_SHARE) shapes.push({ pixels, box: boxOf(queue.subarray(0, pixels), image) });
    else for (let i = 0; i < pixels; i++) owner[queue[i]] = 0;
  }
  return { shapes, owner };
}

/** Края ковра без тонких хвостов в одну-две точки. */
function boxOf(points: Int32Array, { width, height }: Pixels): Box {
  const columns = new Uint32Array(width),
    rows = new Uint32Array(height);
  for (const p of points) {
    columns[p % width]++;
    rows[(p / width) | 0]++;
  }
  const ends = (counts: Uint32Array, across: number) => {
    const isWide = (n: number) => n >= across * MIN_ROW_SHARE,
      first = counts.findIndex(isWide);
    return first < 0
      ? [counts.findIndex((n) => n > 0), counts.findLastIndex((n) => n > 0)]
      : [first, counts.findLastIndex(isWide)];
  };
  const [left, right] = ends(columns, height),
    [top, bottom] = ends(rows, width);
  return { left, right, top, bottom };
}

/** Вверх, но 80,0000001 от деления это 80. */
const wholeCm = (cm: number) => Math.ceil(cm - 0.001);

/** Ковёр из одной или нескольких частей в сантиметрах. work: рабочая область, её и показывает макет.
 *  Ширину и длину округляем вверх: по ним режут ткань. */
export function measure(parts: Shape[], image: Pick<Pixels, "width" | "height">, work: SizeCm) {
  const cmX = work.width / image.width,
    cmY = work.length / image.height,
    edge = (pick: (b: Box) => number, choose: (...n: number[]) => number) => choose(...parts.map((x) => pick(x.box)));
  const width = (edge((b) => b.right, Math.max) - edge((b) => b.left, Math.min) + 1) * cmX,
    length = (edge((b) => b.bottom, Math.max) - edge((b) => b.top, Math.min) + 1) * cmY,
    width_cm = wholeCm(width),
    length_cm = wholeCm(length);
  const area = Math.round(parts.reduce((n, x) => n + x.pixels, 0) * cmX * cmY);
  return { width_cm, length_cm, area_cm2: Math.max(1, Math.min(area, width_cm * length_cm)) };
}

/** Рабочая область, повёрнутая так же, как картинка: раму 180 × 130 рисуют и лёжа, и стоя. */
export const turned = (work: SizeCm, image: Pick<Pixels, "width" | "height">): SizeCm =>
  work.width > work.length === image.width > image.height ? work : { width: work.length, length: work.width };

/** Стороны картинки могут чуть отличаться от рабочей области. Больше этого: значит, поля или не тот макет. */
const MAX_SKEW = 0.02;
export const isSkewed = (work: SizeCm, image: Pick<Pixels, "width" | "height">) =>
  Math.abs((image.width / image.height) * (work.length / work.width) - 1) > MAX_SKEW;
