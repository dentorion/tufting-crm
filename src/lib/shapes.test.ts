import { expect, test } from "vitest";
import type { Rug } from "../../shared/types";
import { guessNames, keepNames, markedSpots, markSpots, rugsFrom } from "./mockupRugs";
import { cutRug } from "./rugPhotos";
import {
  backgroundAt,
  backgroundLike,
  findBackground,
  findShapes,
  isSkewed,
  measure,
  type Pixels,
  turned,
} from "./shapes";

const SIDE = 400,
  WORK = { width: 80, length: 80 };
type Color = [number, number, number];
const WHITE: Color = [255, 255, 255],
  GREEN: Color = [114, 255, 0],
  BLACK: Color = [10, 10, 10],
  RED: Color = [200, 30, 40];

/** Рисунок в сантиметрах макета 80 × 80. */
function draw(background: Color, width = SIDE, height = SIDE) {
  const data = new Uint8ClampedArray(width * height * 4),
    k = SIDE / WORK.width;
  const image: Pixels = { data, width, height };
  const paint = (color: Color, isIn: (x: number, y: number) => boolean, alpha = 1) => {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (isIn((x + 0.5) / k, (y + 0.5) / k)) {
          const at = 4 * (y * width + x);
          color.forEach((v, i) => (data[at + i] = data[at + i] * (1 - alpha) + v * alpha));
          data[at + 3] = 255;
        }
  };
  paint(background, () => true);
  return {
    image,
    rect: (color: Color, left: number, top: number, w: number, h: number) =>
      paint(color, (x, y) => x >= left && x < left + w && y >= top && y < top + h),
    circle: (color: Color, cx: number, cy: number, r: number) =>
      paint(color, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 < r * r),
    /** Полупрозрачные чёрные линии каждые 10 см поверх всего. */
    grid: (color: Color = [0, 0, 0], alpha = 0.3) => paint(color, (x, y) => x % 10 < 0.3 || y % 10 < 0.3, alpha),
    /** Рамка вдоль края, толщина в сантиметрах. */
    frame: (color: Color, wide: number) =>
      paint(color, (x, y) => Math.min(x, y, WORK.width - x, WORK.length - y) < wide),
  };
}
const found = (image: Pixels) => findShapes(image, findBackground(image));
const sizes = (image: Pixels, work = WORK) => found(image).shapes.map((x) => measure([x], image, work));

test("площадь и габариты при сетке: и на белом фоне, и на цветном", () => {
  for (const background of [WHITE, GREEN]) {
    const p = draw(background);
    p.rect(RED, 5, 5, 30, 20);
    p.circle(BLACK, 55, 55, 15);
    p.grid();
    const [rect, circle] = sizes(p.image);
    expect([rect.width_cm, rect.length_cm]).toEqual([30, 20]);
    expect(Math.abs(rect.area_cm2 - 600)).toBeLessThan(6);
    expect([circle.width_cm, circle.length_cm]).toEqual([30, 30]);
    expect(Math.abs(circle.area_cm2 - Math.PI * 225)).toBeLessThan(7);
  }
});

test("цвет фона внутри ковра это ковёр, а чёрного на картинке может быть больше, чем фона", () => {
  const p = draw(WHITE);
  p.rect(BLACK, 1, 1, 78, 78);
  p.rect(WHITE, 20, 20, 30, 30);
  p.grid();
  const [rug, ...rest] = sizes(p.image);
  expect(rest).toEqual([]);
  expect(Math.abs(rug.area_cm2 - 78 * 78)).toBeLessThan(60);
});

test("без сетки, у самого края, с мелкими точками и хвостом от сетки", () => {
  const p = draw(WHITE);
  p.rect(RED, 0, 30, 40, 20);
  p.rect(BLACK, 70, 70, 1, 1);
  p.rect(RED, 40, 40, 20, 0.2);
  expect(sizes(p.image)).toEqual([{ width_cm: 40, length_cm: 20, area_cm2: expect.closeTo(804, -1) }]);
});

test("рамка вокруг макета это не ковёр, даже когда ковёр её касается и сетка бледная", () => {
  for (const background of [WHITE, GREEN]) {
    const p = draw(background);
    p.rect(BLACK, 0, 10, 30, 20);
    p.circle(BLACK, 55, 55, 15);
    p.grid(RED, 0.1);
    p.frame(RED, 0.6);
    const [rect, circle, ...rest] = sizes(p.image);
    expect(rest).toEqual([]);
    expect(rect).toMatchObject({ width_cm: 29, length_cm: 20 });
    expect(circle).toMatchObject({ width_cm: 30, length_cm: 30 });
  }
});

test("кайма толще двух процентов это ковёр", () => {
  const p = draw(WHITE);
  p.frame(RED, 3);
  // Фон здесь внутри, поэтому его показывают пальцем.
  const shapes = findShapes(p.image, backgroundAt(p.image, 200, 200)).shapes;
  expect(measure(shapes, p.image, WORK)).toMatchObject({ width_cm: 80, length_cm: 80 });
});

test("тёмная сетка на белом и серый ковёр ровно между цветом фона и сетки", () => {
  const p = draw(WHITE),
    GRAY: Color = [150, 150, 150];
  p.rect(GRAY, 5, 5, 30, 20);
  p.rect(RED, 42, 42, 38, 38);
  p.grid([50, 50, 50], 1);
  expect(sizes(p.image)).toEqual([
    { width_cm: 30, length_cm: 20, area_cm2: expect.closeTo(600, -1) },
    { width_cm: 38, length_cm: 38, area_cm2: expect.closeTo(1444, -1) },
  ]);
});

test("белое место, которое ковёр отрезал от фона, входит в ковёр, а половина макета нет", () => {
  const p = draw(WHITE);
  p.rect(RED, 45, 50, 30, 30);
  p.rect(WHITE, 55, 60, 10, 20);
  // Полоса делит макет на две части, обе остаются фоном.
  p.rect(BLACK, 30, 0, 5, 80);
  p.grid();
  expect(sizes(p.image)).toEqual([
    { width_cm: 5, length_cm: 80, area_cm2: expect.closeTo(400, -1) },
    { width_cm: 30, length_cm: 30, area_cm2: expect.closeTo(900, -1) },
  ]);
});

test("пустой макет: ковров нет", () => {
  const p = draw(GREEN);
  p.grid();
  expect(found(p.image).shapes).toEqual([]);
});

test("отражение и поворот площадь не меняют", () => {
  const p = draw(WHITE);
  p.rect(RED, 5, 5, 30, 20);
  p.circle(BLACK, 30, 25, 9);
  p.grid();
  const { data, width } = p.image;
  const moved = (from: (x: number, y: number) => number) => {
    const copy = new Uint8ClampedArray(data.length);
    for (let y = 0; y < width; y++)
      for (let x = 0; x < width; x++) copy.set(data.subarray(4 * from(x, y), 4 * from(x, y) + 4), 4 * (y * width + x));
    return { data: copy, width, height: width };
  };
  const [before] = sizes(p.image);
  expect(sizes(moved((x, y) => y * width + width - 1 - x))).toEqual([before]);
  expect(sizes(moved((x, y) => x * width + y))).toEqual([
    { ...before, width_cm: before.length_cm, length_cm: before.width_cm },
  ]);
});

test("фон показали пальцем", () => {
  const p = draw(RED);
  p.rect(GREEN, 10, 10, 60, 60);
  p.rect(BLACK, 20, 20, 10, 10);
  const inside = findShapes(p.image, backgroundAt(p.image, 5, 5)).shapes;
  expect(measure(inside, p.image, WORK).area_cm2).toBe(3600);

  // Попали в линию сетки: фон всё равно зелёный.
  const g = draw(GREEN);
  g.rect(RED, 25, 25, 20, 20);
  g.grid();
  const { shapes } = findShapes(g.image, backgroundAt(g.image, 50, 75));
  expect(measure(shapes, g.image, WORK)).toMatchObject({ width_cm: 20, length_cm: 20 });
});

test("цвет фона вписали: чуть неточный подходит вместе с сеткой, а того, что только внутри или нет совсем, у края нет", () => {
  const p = draw(WHITE);
  p.rect(BLACK, 5, 5, 70, 70);
  p.rect(RED, 20, 20, 30, 30);
  p.grid();
  const by = (color: Color) => findShapes(p.image, backgroundLike(p.image, color));
  const { shapes, hasBackground } = by([250, 250, 248]);
  expect([shapes.length, hasBackground]).toEqual([1, true]);
  expect(measure(shapes, p.image, WORK)).toMatchObject({ width_cm: 70, length_cm: 70 });
  expect([by(RED).hasBackground, by([0, 0, 255]).hasBackground]).toEqual([false, false]);
});

test("прямоугольная рама: лежачая картинка подходит и к стоячей зоне, другая форма заметна", () => {
  const p = draw(WHITE, 400, 200);
  p.rect(RED, 10, 10, 20, 10);
  const work = turned({ width: 60, length: 120 }, p.image);
  expect(work).toEqual({ width: 120, length: 60 });
  expect(sizes(p.image, work)[0]).toMatchObject({ width_cm: 30, length_cm: 15, area_cm2: 450 });
  expect([isSkewed(work, p.image), isSkewed(WORK, p.image)]).toEqual([false, true]);
});

test("названия: части одного ковра складываются, отключённое место не в счёте, прежние ковры узнаются", () => {
  const p = draw(WHITE);
  p.rect(RED, 5, 5, 20, 10);
  p.rect(RED, 5, 20, 20, 10);
  p.rect(BLACK, 40, 40, 30, 30);
  const { shapes } = found(p.image),
    picture = { image: p.image, work: WORK },
    known = [{ id: "a", name: "Луна", width_cm: 31, length_cm: 30, area_cm2: null }] as Rug[];
  const spots = guessNames(shapes, picture, known);
  expect(spots.map((x) => x.name)).toEqual(["", "", "Луна"]);
  // Без названий это разные ковры.
  expect(rugsFrom(spots, picture, known)).toHaveLength(3);

  const named = spots.map((x, i) => (i < 2 ? { ...x, name: i ? "кот " : "Кот" } : x));
  expect(rugsFrom(named, picture, known)).toMatchObject([
    { name: "Кот", spots: [0, 1], area_cm2: 400, width_cm: 20, length_cm: 25, rug: undefined },
    { name: "Луна", spots: [2], area_cm2: 900, rug: { id: "a" } },
  ]);
  const off = named.map((x, i) => ({ ...x, isOff: i === 0 }));
  expect(rugsFrom(off, picture, known)[0]).toMatchObject({ spots: [1], area_cm2: 200 });
  expect(keepNames([...shapes].reverse(), off).map((x) => [x.name, x.isOff])).toEqual([
    ["Луна", false],
    ["кот ", false],
    ["Кот", true],
  ]);
});

test("фото из макета: ковёр узнаём по отметкам на отражённой картинке и разворачиваем обратно, соседа не берём", () => {
  const p = draw(WHITE);
  // Ковёр из двух частей: RED слева, BLACK справа. Между ними чужой GREEN.
  p.rect(RED, 5, 5, 20, 20);
  p.rect(GREEN, 30, 10, 5, 5);
  p.rect(BLACK, 40, 5, 10, 20);
  const { width, height, data } = p.image,
    mirrored: Pixels = { width, height, data: new Uint8ClampedArray(data.length) };
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    mirrored.data.set(data.subarray(4 * i, 4 * i + 4), 4 * (i - x + width - 1 - x));
  }
  const before = found(p.image),
    spots = before.shapes.flatMap(({ pixels }, i) => (pixels > 1000 ? i : [])),
    marks = markSpots(before, p.image, spots, true);
  expect(spots).toHaveLength(2);
  const saved = found(mirrored),
    again = markedSpots(marks, saved, mirrored);
  expect(again).toHaveLength(2);
  const cut = cutRug(mirrored, saved, again, true),
    at = (share: number) => {
      const i = 4 * (Math.floor(cut.height / 2) * cut.width + Math.floor(cut.width * share));
      return [...cut.data.subarray(i, i + 3)];
    };
  // 45 см и поля по 5 %: красное слева, как на исходном рисунке, чужое и края закрыты фоном.
  expect([at(0.2), at(0.9)]).toEqual([RED, BLACK]);
  expect(new Set([at(0.01), at(0.59), at(0.99)].map(String)).size).toBe(1);
  // Не тот макет: ковёр не узнали.
  expect(markedSpots(marks, before, p.image)).toEqual([]);
});
