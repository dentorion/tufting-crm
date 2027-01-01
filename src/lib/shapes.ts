// Ковры на картинке макета: где фон, где ковры и сколько каждый занимает. Чистый расчёт по точкам, без экрана.
import type { Rgb } from "./color";

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
/** Сетка: прямые тонкие линии любого цвета. columns и rows: по каким столбцам и рядам точек они идут. */
type Lines = { color: Rgb; columns: Uint8Array; rows: Uint8Array };
/** lines: null, если сетки нет. frame: на столько точек от края тянется рамка вокруг макета. */
export type Background = { color: Rgb; lines: Lines | null; frame: number };
/** Прямоугольник в точках, правый и нижний край входят. */
type Box = { left: number; right: number; top: number; bottom: number };
export type Shape = { pixels: number; box: Box };
/** owner: для каждой точки номер ковра с единицы, 0 это фон и мусор. hasBackground: цвет фона есть у края, иначе вся картинка один ковёр. */
export type Shapes = { shapes: Shape[]; owner: Uint16Array<ArrayBuffer>; hasBackground: boolean };
type SizeCm = { width: number; length: number };

/** Насколько цвет точки может отличаться от фона: сжатие в JPEG немного меняет цвета.
 *  Больше обычного не надо: светлая шерсть на белом макете отличается от него чуть-чуть. */
export const TOLERANCE = { min: 4, usual: 10, max: 60 };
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
/** Столько цветов у края проверяем на сетку. */
const CANDIDATES = 12;

/** Рамка: почти одноцветное кольцо у края. Дальше такой доли меньшей стороны это уже не рамка, а ковёр или поля. */
const FRAME = { maxDepth: 0.02, colorGap: 40, minShare: 0.9, endShare: 0.5, blur: 2 };
/** Цвет, который вписал человек, может чуть отличаться от цвета на картинке. */
const TYPED_GAP = 16;
/** Поля такой яркости это сам белый макет, а не рамка. */
const BLANK = 235;

/** Линии сетки. Точка линии отличается от фона, а на расстоянии gap (доля большей стороны) по обе стороны от неё фон. */
const LINE = {
  gap: 0.006,
  colorGap: 5,
  /** Вдоль такой доли картинки по обе стороны линии должен быть фон. */
  minAlong: 0.02,
  /** Короче этого линия годится, но сетку не доказывает. */
  proofAlong: 0.05,
  /** Такая доля точек между двумя полосами фона и есть линия. */
  minHits: 0.6,
  /** Сетка есть, если длина линий не меньше такой доли ширины с высотой. */
  minTotal: 0.5,
  /** Размытый край линии, точек. */
  blur: 2,
  /** Линии поверх друг друга темнее одной. */
  maxStrength: 1.3,
  tolerance: 20,
};
/** Для поиска сетки вдоль линии хватает стольких точек: так в несколько раз быстрее. */
const LINE_SAMPLES = 200;
/** Часть фона меньше такой доли главной может быть белым местом ковра. */
const POCKET_SHARE = 0.25;

const at = ({ data }: Pixels, p: number): Rgb => [data[4 * p], data[4 * p + 1], data[4 * p + 2]];
/** Цвет точки отличается от color не больше чем на gap. То же, что farthest, но без списков: так проверяют миллионы точек. */
const isNear = ({ data }: Pixels, p: number, color: Rgb, gap: number) =>
  Math.abs(data[4 * p] - color[0]) <= gap &&
  Math.abs(data[4 * p + 1] - color[1]) <= gap &&
  Math.abs(data[4 * p + 2] - color[2]) <= gap;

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

/** Цвета полосы у края, сразу за рамкой. */
function edgeColors(image: Pixels, frame: number): Colors {
  const { width, height } = image,
    edge = frame + Math.max(1, Math.round(Math.min(width, height) * EDGE_SHARE));
  return colorsOf(image, (x, y) => {
    const depth = Math.min(x, y, width - 1 - x, height - 1 - y);
    return depth >= frame && depth < edge;
  });
}

/** На сколько точек от края тянется рамка вокруг макета. 0: рамки нет. */
function frameDepth(image: Pixels): number {
  const { width, height } = image,
    color = at(image, (height >> 1) * width);
  if (Math.min(...color) >= BLANK) return 0;
  /** Доля точек цвета рамки в кольце на глубине d. */
  const share = (d: number) => {
    let same = 0,
      all = 0;
    const check = (x: number, y: number) => {
      all++;
      if (isNear(image, y * width + x, color, FRAME.colorGap)) same++;
    };
    for (let x = d; x < width - d; x++) [d, height - 1 - d].forEach((y) => check(x, y));
    for (let y = d; y < height - d; y++) [d, width - 1 - d].forEach((x) => check(x, y));
    return same / all;
  };
  if (share(0) < FRAME.minShare) return 0;
  for (let d = 1; d <= Math.min(width, height) * FRAME.maxDepth; d++)
    if (share(d) < FRAME.endShare) return d + FRAME.blur;
  return 0;
}

const gapOf = ({ width, height }: Pixels) => Math.ceil(Math.max(width, height) * LINE.gap);

/** Ищет сетку на фоне цвета color. total: общая длина найденных линий. */
function linesOf(image: Pixels, color: Rgb, frame: number): Lines & { total: number } {
  const { data, width, height } = image,
    gap = gapOf(image),
    sum = [0, 0, 0];
  let hits = 0,
    total = 0;
  /** across: сколько линий может быть, along: их длина. step и next: шаг между соседними точками поперёк и вдоль линии. */
  const scan = (across: number, along: number, step: number, next: number) => {
    const found = new Uint8Array(across),
      skip = Math.max(1, Math.floor(along / LINE_SAMPLES));
    for (let i = frame + gap; i < across - frame - gap; i++) {
      const own = [0, 0, 0];
      let sides = 0,
        hit = 0;
      for (let j = frame; j < along - frame; j += skip) {
        const p = i * step + j * next;
        if (!isNear(image, p - gap * step, color, LINE.colorGap)) continue;
        if (!isNear(image, p + gap * step, color, LINE.colorGap)) continue;
        sides++;
        if (isNear(image, p, color, LINE.colorGap)) continue;
        hit++;
        for (let k = 0; k < 3; k++) own[k] += data[4 * p + k];
      }
      if (sides * skip < along * LINE.minAlong || hit < sides * LINE.minHits) continue;
      found[i] = 1;
      hits += hit;
      own.forEach((v, k) => (sum[k] += v));
      if (sides * skip >= along * LINE.proofAlong) total += hit * skip;
    }
    return found;
  };
  const columns = scan(width, height, 1, width),
    rows = scan(height, width, width, 1);
  return { columns, rows, total, color: [sum[0] / hits, sum[1] / hits, sum[2] / hits] };
}

/** Фон этого цвета с его сеткой. */
function backgroundOf(image: Pixels, color: Rgb, frame: number): Background & { total: number } {
  const { total, ...lines } = linesOf(image, color, frame),
    hasGrid = total >= (image.width + image.height) * LINE.minTotal;
  return { color, frame, total, lines: hasGrid ? lines : null };
}

/** Узнаёт фон сам. Цвет, у которого есть сетка, важнее самого частого: чёрного на макете бывает больше, чем фона. */
export function findBackground(image: Pixels): Background {
  const frame = frameDepth(image),
    colors = edgeColors(image, frame);
  const [best] = colors
    .slice(0, CANDIDATES)
    .map(({ color, count }) => {
      const background = backgroundOf(image, color, frame);
      return { background, score: background.lines ? background.total * Math.sqrt(count) : 0 };
    })
    .sort((a, b) => b.score - a.score);
  // Сортировка не меняет порядок равных: без сетки первым останется самый частый цвет.
  return best.background;
}

/** Фон, который показал человек: самый частый цвет под пальцем. В одну точку легко попасть линией сетки. */
export function backgroundAt(image: Pixels, x: number, y: number): Background {
  const finger = Math.max(1, Math.round(Math.max(image.width, image.height) * FINGER_SHARE)),
    [{ color }] = colorsOf(image, (px, py) => Math.max(Math.abs(px - x), Math.abs(py - y)) <= finger);
  return backgroundOf(image, color, frameDepth(image));
}

/** Фон, цвет которого вписал человек: самый частый похожий на картинке. Похожего нет: берём как вписали. */
export function backgroundLike(image: Pixels, typed: Rgb): Background {
  const [like] = colorsOf(image, (x, y) => isNear(image, y * image.width + x, typed, TYPED_GAP));
  return backgroundOf(image, like?.color ?? typed, frameDepth(image));
}

/** Номера столбцов или рядов, где может лежать сетка: сами линии с размытым краем и полосы у краёв картинки,
 *  где у линии фон только с одной стороны. */
function widen(lines: Uint8Array, strip: number): Uint8Array {
  const wide = new Uint8Array(lines.length);
  lines.forEach((isLine, i) => {
    if (isLine) wide.fill(1, Math.max(0, i - LINE.blur), i + LINE.blur + 1);
  });
  return wide.fill(1, 0, strip).fill(1, lines.length - strip);
}

/** Точка фона, рамки или сетки. Цвет сетки не главное: серый ковёр бывает ровно между белым фоном и серой линией,
 *  поэтому точка должна ещё и лежать на линии. */
function backgroundTest(image: Pixels, { color, lines, frame }: Background, tolerance: number) {
  const { width, height } = image,
    isPlain = new Uint8Array(width * height);
  for (let p = 0; p < isPlain.length; p++) isPlain[p] = isNear(image, p, color, tolerance) ? 1 : 0;
  const isFrame = (x: number, y: number) => Math.min(x, y, width - 1 - x, height - 1 - y) < frame;
  if (!lines) return (p: number) => isPlain[p] === 1 || isFrame(p % width, (p / width) | 0);

  const reach = gapOf(image) + 1,
    columns = widen(lines.columns, frame + reach),
    rows = widen(lines.rows, frame + reach);
  const isOpen = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height || isPlain[y * width + x] === 1 || isFrame(x, y);
  const onLine = (x: number, y: number) =>
    (columns[x] && (rows[y] || isOpen(x - reach, y) || isOpen(x + reach, y))) ||
    (rows[y] && (columns[x] || isOpen(x, y - reach) || isOpen(x, y + reach)));
  const step = lines.color.map((v, i) => v - color[i]),
    length = step.reduce((n, v) => n + v * v, 0),
    gap = Math.max(tolerance, LINE.tolerance);
  /** Цвет между фоном и линией. */
  const isLineColor = (p: number) => {
    const c = at(image, p),
      along = c.reduce((n, v, i) => n + (v - color[i]) * step[i], 0) / length,
      k = Math.min(LINE.maxStrength, Math.max(0, along));
    return c.every((v, i) => Math.abs(v - color[i] - step[i] * k) <= gap);
  };
  return (p: number) => {
    if (isPlain[p]) return true;
    const x = p % width,
      y = (p / width) | 0;
    return isFrame(x, y) || (!!onLine(x, y) && isLineColor(p));
  };
}

/** Находит ковры. Фоном считаем только то, что связано с краем картинки: такой же цвет внутри ковра это ковёр.
 *  Кусок фона, который ковёр отрезал от остального, тоже ковёр: белый живот у нижнего края. */
export function findShapes(image: Pixels, background: Background, tolerance = TOLERANCE.usual): Shapes {
  const { width, height } = image,
    size = width * height,
    isBackground = backgroundTest(image, background, tolerance);
  const NONE = 0xffff,
    owner = new Uint16Array(size).fill(NONE),
    queue = new Int32Array(size);
  /** Меняет номер was на id у связанных точек, начиная с from, и отдаёт, сколько их. Сами точки остаются в начале queue. */
  const paint = (from: number, was: number, id: number, isOurs: (p: number) => boolean = () => true) => {
    let count = 1;
    queue[0] = from;
    owner[from] = id;
    const visit = (p: number) => {
      if (owner[p] !== was || !isOurs(p)) return;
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
  let outside = 0;
  const start = (p: number) => {
    if (owner[p] === NONE && isBackground(p)) outside += paint(p, NONE, 0, isBackground);
  };
  for (let x = 0; x < width; x++) [x, size - width + x].forEach(start);
  for (let y = 0; y < height; y++) [y * width, y * width + width - 1].forEach(start);
  const inFrame = size - (width - 2 * background.frame) * (height - 2 * background.frame);

  const shapes: Shape[] = [];
  for (let p = 0; p < size; p++) {
    if (owner[p] !== NONE) continue;
    const pixels = paint(p, NONE, shapes.length + 1);
    if (pixels >= size * MIN_SHARE) shapes.push({ pixels, box: boxOf(queue.subarray(0, pixels), image) });
    else for (let i = 0; i < pixels; i++) owner[queue[i]] = 0;
  }

  // Куски фона: сколько в каждом точек и каких ковров он касается.
  const parts: { from: number; pixels: number; rugs: Set<number> }[] = [];
  for (let p = 0; p < size; p++) {
    if (owner[p] !== 0) continue;
    const pixels = paint(p, 0, NONE),
      rugs = new Set<number>();
    // Такой большой кусок карманом не бывает, соседей у него не ищем.
    for (let i = 0; i < pixels && pixels < size * POCKET_SHARE; i++) {
      const q = queue[i],
        x = q % width;
      for (const near of [x > 0 ? q - 1 : q, x < width - 1 ? q + 1 : q, q - width, q + width])
        if (near >= 0 && near < size && owner[near] !== NONE && owner[near] !== 0) rugs.add(owner[near]);
    }
    parts.push({ from: p, pixels, rugs });
  }
  const main = Math.max(...parts.map((x) => x.pixels));
  for (const { from, pixels, rugs } of parts) {
    const [id] = rugs,
      isPocket = rugs.size === 1 && pixels < main * POCKET_SHARE;
    paint(from, NONE, isPocket ? id : 0);
    if (!isPocket) continue;
    const shape = shapes[id - 1],
      { box } = shape,
      own = boxOf(queue.subarray(0, pixels), image);
    shape.pixels += pixels;
    shape.box = {
      left: Math.min(box.left, own.left),
      right: Math.max(box.right, own.right),
      top: Math.min(box.top, own.top),
      bottom: Math.max(box.bottom, own.bottom),
    };
  }
  return { shapes, owner, hasBackground: outside - inFrame >= size * MIN_SHARE };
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
