// Полки с пряжей на складе: порядок, группы и поиск по номеру цвета.
import { PLAN_SCRAP_G } from "../../shared/domain";
import { compareNames } from "../../shared/names";
import type { Skein, Yarn } from "../../shared/types";
import { modelTitle } from "../../shared/yarn";
import { oklch, parseColor } from "./color";
import { lightFirst, totalGrams } from "./stock";

/** Порядок полок. Первый основной. */
export const SHELF_ORDERS = ["model", "brand", "color", "amount"] as const;
export type ShelfOrder = (typeof SHELF_ORDERS)[number];

/** Выбор хранится на устройстве, как и палитра. */
const KEY = "yarnOrder";
export const savedOrder = (): ShelfOrder =>
  SHELF_ORDERS.find((x) => x === localStorage.getItem(KEY)) ?? SHELF_ORDERS[0];
export const saveOrder = (order: ShelfOrder) => localStorage.setItem(KEY, order);

/** Мини-режим: одни мотки, без полок. Тоже у каждого устройства свой. */
const MINI_KEY = "yarnMini";
export const savedMini = (): boolean => localStorage.getItem(MINI_KEY) === "1";
export const saveMini = (isMini: boolean) => localStorage.setItem(MINI_KEY, isMini ? "1" : "");

/** Всё, что лежит на складе одного цвета. */
export type YarnShelf = { yarn: Yarn; skeins: Skein[] };
/** Без title полки идут одним списком. */
type ShelfGroup = { title?: string; shelves: YarnShelf[] };

/** Чем меньше насыщенность, тем ближе к серому. Такие цвета в круг оттенков не ставим. */
const NEUTRAL_CHROMA = 0.04;
/** Круг начинаем с красного, розовые попадают в конец. */
const FIRST_HUE = 15;
/** Ширина одного семейства оттенков, в градусах. */
const FAMILY = 30;
const CIRCLE = 360;

/** Градиент: сначала белый, серый, чёрный, потом оттенки по кругу. Внутри семейства то от светлого к тёмному,
 *  то обратно: соседние семейства сходятся тёмным к тёмному и светлым к светлому, поэтому скачков нет. */
export function byGradient(yarns: Yarn[]): Yarn[] {
  const keyed = yarns.map((yarn) => {
    const { l, c, h } = oklch(parseColor(yarn.hex)!);
    return { yarn, l, family: c < NEUTRAL_CHROMA ? -1 : Math.floor(((h - FIRST_HUE + CIRCLE) % CIRCLE) / FAMILY) };
  });
  // Направление считаем по семействам, которые есть: пропущенное сбило бы чередование.
  const present = [...new Set(keyed.map((x) => x.family))].sort((a, b) => a - b);
  const isLightFirst = (family: number) => present.indexOf(family) % 2 === 0;
  return keyed
    .sort(
      (a, b) =>
        a.family - b.family ||
        (isLightFirst(a.family) ? b.l - a.l : a.l - b.l) ||
        compareNames(a.yarn.color, b.yarn.color),
    )
    .map((x) => x.yarn);
}

const plain = (text: string) => text.replace(/\s/g, "").toLowerCase();
const noZeros = (text: string) => text.replace(/^0+(?=.)/, "");
/** Насколько номер подходит: 0 совпал, 1 так начинается, 2 такое есть внутри. Нули в начале не важны. null: не подходит. */
function colorMatch(color: string, query: string): number | null {
  const number = noZeros(plain(color)),
    wanted = noZeros(plain(query));
  if (number === wanted) return 0;
  const at = number.indexOf(wanted);
  return at < 0 ? null : at ? 2 : 1;
}
/** Подходящие номера, самые точные первыми. Пустой запрос ничего не меняет. */
export const foundByColor = <T>(list: T[], query: string, colorOf: (x: T) => string): T[] =>
  plain(query)
    ? list
        .map((x) => ({ x, rank: colorMatch(colorOf(x), query) }))
        .filter((m) => m.rank !== null)
        .sort((a, b) => a.rank! - b.rank!)
        .map((m) => m.x)
    : list;

/** Цвета, которых на складе почти не осталось. */
export const leftovers = (yarns: Yarn[], skeins: Skein[]) =>
  yarns.filter((yarn) => {
    const left = totalGrams(skeins.filter((k) => k.yarn_id === yarn.id && k.state === "shelf"));
    return left > 0 && left < PLAN_SCRAP_G;
  });

/** Часть полосы, которую делят поровну: без неё последние граммы цвета не было бы видно. */
const EVEN_SHARE = 0.4;
/** Ширина каждого цвета на полосе, в сумме 1: тем шире, чем больше весит. */
export function bandShares(weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => EVEN_SHARE / weights.length + ((1 - EVEN_SHARE) * w) / total);
}
/** Какой цвет в этом месте полосы. at: от 0 до 1, за краем берём крайний. */
export function bandIndex(shares: number[], at: number): number {
  let end = 0;
  const found = shares.findIndex((x) => at < (end += x));
  return found < 0 ? shares.length - 1 : found;
}

const gramsOf = (shelves: YarnShelf[]) => totalGrams(shelves.flatMap((x) => x.skeins));

/** Непустые полки в выбранном порядке. При поиске групп нет: иначе точный номер оказался бы в середине. */
export function shelfGroups(yarns: Yarn[], skeins: Skein[], order: ShelfOrder, query = ""): ShelfGroup[] {
  const sorted = order === "color" ? byGradient(yarns) : lightFirst(yarns);
  const shelves = sorted
    .map((yarn) => ({ yarn, skeins: skeins.filter((s) => s.yarn_id === yarn.id && s.state === "shelf") }))
    .filter((x) => x.skeins.length);
  if (order === "amount") shelves.sort((a, b) => gramsOf([b]) - gramsOf([a]));

  const isFlat = order === "color" || order === "amount";
  if (isFlat || plain(query)) {
    const found = foundByColor(shelves, query, (x) => x.yarn.color);
    return found.length ? [{ shelves: found }] : [];
  }
  const groups = new Map<string, YarnShelf[]>();
  for (const x of shelves) {
    const title = order === "brand" ? x.yarn.brand : modelTitle(x.yarn);
    groups.set(title, [...(groups.get(title) ?? []), x]);
  }
  return [...groups]
    .map(([title, list]) => ({ title, shelves: list }))
    .sort((a, b) => gramsOf(b.shelves) - gramsOf(a.shelves));
}
