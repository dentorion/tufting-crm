// Какой ковёр на каком месте макета. Места с одним названием это части одного ковра.
import { sameName } from "../../shared/names";
import { rugArea } from "../../shared/costs";
import type { Rug } from "../../shared/types";
import { measure, type Pixels, type Shape } from "./shapes";

type Size = ReturnType<typeof measure>;
/** isOff: это не ковёр. */
export type Spot = Shape & { name: string; isOff: boolean };
/** spots: номера мест. rug: такой ковёр уже есть на полотне. */
export type FoundRug = Size & { name: string; spots: number[]; rug?: Rug };
type Picture = { image: Pick<Pixels, "width" | "height">; work: { width: number; length: number } };

/** Габариты с рамы и с картинки могут немного расходиться, см. */
const SIZE_GAP_CM = 3;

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
