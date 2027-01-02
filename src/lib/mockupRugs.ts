// Какой ковёр на каком месте макета. Места с одним названием это части одного ковра.
import { sameName } from "../../shared/names";
import { rugArea } from "../../shared/costs";
import type { Rug } from "../../shared/types";
import { type SpotMark, WHOLE_PICTURE, WHOLE_SIDE } from "../../shared/mockup";
import { measure, type Pixels, type Shape, type Shapes } from "./shapes";

type Size = ReturnType<typeof measure>;
/** isOff: это не ковёр. */
export type Spot = Shape & { name: string; isOff: boolean };
/** spots: номера мест. rug: такой ковёр уже есть на полотне. */
export type FoundRug = Size & { name: string; spots: number[]; rug?: Rug };
type Side = Pick<Pixels, "width" | "height">;
type Picture = { image: Side; work: { width: number; length: number } };

/** Габариты с рамы и с картинки могут немного расходиться, см. */
const SIZE_GAP_CM = 3;
/** Насколько место на сохранённой картинке может отличаться от отмеченного. */
const SAME_SIZE = 0.05;

/** Собирает ковры из мест. Место без названия пока отдельный ковёр. */
export function rugsFrom(spots: Spot[], { image, work }: Picture, known: Rug[]): FoundRug[] {
  const groups: { name: string; spots: number[] }[] = [];
  spots.forEach((spot, i) => {
    if (spot.isOff) return;
    const name = spot.name.trim(),
      same = name && groups.find((g) => sameName(g.name, name));
    if (same) same.spots.push(i);
    else groups.push({ name, spots: [i] });
  });
  return groups.map((g) => ({
    ...g,
    ...measure(
      g.spots.map((i) => spots[i]),
      image,
      work,
    ),
    rug: known.find((r) => sameName(r.name, g.name)),
  }));
}

const isNear = (a: number, b: number) => Math.abs(a - b) <= SIZE_GAP_CM;
/** Подставляет названия ковров, которые уже есть на полотне: единственный на единственное место, иначе по габаритам. */
export function guessNames(shapes: Shape[], { image, work }: Picture, known: Rug[]): Spot[] {
  const free = [...known];
  const isOnly = shapes.length === 1 && known.length === 1;
  return shapes.map((shape) => {
    const { width_cm, length_cm, area_cm2 } = measure([shape], image, work);
    const fits = free
      .filter((r) => isOnly || (isNear(r.width_cm!, width_cm) && isNear(r.length_cm!, length_cm)))
      .sort((a, b) => Math.abs(rugArea(a) - area_cm2) - Math.abs(rugArea(b) - area_cm2));
    if (fits[0]) free.splice(free.indexOf(fits[0]), 1);
    return { ...shape, name: fits[0]?.name ?? "", isOff: false };
  });
}

/** Места ковра на макете, который уже сохранён: узнаём по габаритам. Пусто: не нашли или он был из нескольких частей. */
export const guessSpots = (rug: Rug, shapes: Shape[], picture: Picture, known: Rug[]): number[] =>
  guessNames(shapes, picture, known).flatMap((spot, i) => (sameName(spot.name, rug.name) ? i : []));

/** Отмечает места ковра, чтобы потом узнать их на сохранённом макете. isMirrored: его сохранят отражённым. */
export function markSpots(
  { shapes, owner }: Shapes,
  { width, height }: Side,
  spots: number[],
  isMirrored: boolean,
): SpotMark[] {
  return spots.map((i) => {
    // Середина самого длинного ряда точек: она далеко от краёв, и сжатие картинки её не сдвинет.
    let best = { length: 0, x: 0, y: 0 };
    const { left, right, top, bottom } = shapes[i].box;
    for (let y = top; y <= bottom; y++)
      for (let x = left, length = 0; x <= right; x++) {
        length = owner[y * width + x] === i + 1 ? length + 1 : 0;
        if (length > best.length) best = { length, x: x - (length - 1) / 2, y };
      }
    const x = (best.x + 0.5) / width;
    return {
      x: Math.round((isMirrored ? 1 - x : x) * WHOLE_SIDE),
      y: Math.round(((best.y + 0.5) / height) * WHOLE_SIDE),
      size: Math.max(1, Math.round((shapes[i].pixels / (width * height)) * WHOLE_PICTURE)),
    };
  });
}

/** Места по отметкам. Хоть одно не совпало: пусто, чтобы не взять чужой ковёр. */
export function markedSpots(marks: SpotMark[], { shapes, owner }: Shapes, { width, height }: Side): number[] {
  const spots = marks.map(({ x, y, size }) => {
    const at = (share: number, side: number) => Math.min(side - 1, Math.floor((share / WHOLE_SIDE) * side)),
      i = owner[at(y, height) * width + at(x, width)] - 1,
      now = i < 0 ? 0 : (shapes[i].pixels / (width * height)) * WHOLE_PICTURE;
    return Math.abs(now - size) <= size * SAME_SIZE ? i : -1;
  });
  return spots.includes(-1) || new Set(spots).size < spots.length ? [] : spots;
}

/** Фон уточнили, и места посчитаны заново: названия остаются там, где были. */
export function keepNames(shapes: Shape[], before: Spot[]): Spot[] {
  const free = [...before];
  return shapes.map((shape) => {
    const { box } = shape,
      i = free.findIndex(({ box: b }) => {
        const x = (b.left + b.right) / 2,
          y = (b.top + b.bottom) / 2;
        return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      });
    const [same] = i < 0 ? [] : free.splice(i, 1);
    return { ...shape, name: same?.name ?? "", isOff: same?.isOff ?? false };
  });
}
