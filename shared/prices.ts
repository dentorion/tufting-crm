// Как менялись цены материалов: одна точка это все покупки товара за один день.
import { GRAMS_PER_KG, type Kind, UNIT } from "./domain";
import { kindFinder } from "./kinds";
import { itemsTotal } from "./purchases";
import { sumOf } from "./sum";
import type { Material, Purchase, PurchaseItem, Yarn } from "./types";
import { sameModel } from "./yarn";

/** Фирма пряжи, цены которой показываем в «Закупках». */
export const PRICED_BRAND = "YarnArt";

/** За сколько считается цена: пряжа за 100 г, ткани за м², клей за кг. Поэтому покупки разного размера сравнимы. */
export const PRICE_PER = { yarn: 100, canvas: UNIT.canvas, backing: UNIT.backing, glue: GRAMS_PER_KG };
export type PricedKind = keyof typeof PRICE_PER;
export const isPriced = (kind: Kind): kind is PricedKind => kind in PRICE_PER;

/** price: гроши за единицу из PRICE_PER. amount: сколько купили, пряжу в мотках, ткань в см², клей в граммах. total: сколько заплатили. */
export type PricePoint = { date: string; price: number; amount: number; total: number };
export type PriceLine = {
  /** Модель пряжи. У материалов линия одна на вид, поэтому здесь сам вид. */
  name: string;
  /** По порядку дат. */
  points: PricePoint[];
  average: number;
  last: PricePoint;
  /** Из одинаковых цен берём самую позднюю. */
  min: PricePoint;
  max: PricePoint;
  /** На сколько процентов последняя цена отличается от средней. null: сравнивать не с чем, точка одна. */
  change: number | null;
};

/** Группы в том порядке, в каком впервые встретились. Map.groupBy есть не во всех телефонах. */
function groupBy<T>(list: T[], keyOf: (x: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const x of list) groups.set(keyOf(x), [...(groups.get(keyOf(x)) ?? []), x]);
  return groups;
}

/** Граммы или см²: вес мотка или банки, умноженный на их число, либо сама площадь. */
const size = (i: PurchaseItem) => i.qty * (i.skein_g ?? i.can_g ?? 1);
/** Сколько купили по весу или площади, а не мотками и банками. */
export const amountOf = (items: PurchaseItem[]) => sumOf(items, size);
/** На сколько процентов новое больше старого. null: сравнивать не с чем. */
export const percentChange = (now: number | null, before: number | null) =>
  now === null || !before ? null : Math.round((now / before - 1) * 100);
/** За сколько считается цена вида. Чего нет в PRICE_PER, то за штуку. */
export const pricePer = (kind: Kind): number => (isPriced(kind) ? PRICE_PER[kind] : UNIT[kind]);
/** Нулевая цена у подаренного и у того, что уже лежало на складе. Среднюю оно не занижает. */
const isPaid = (i: PurchaseItem) => i.total > 0;
/** Средняя цена с учётом размера: маленькая покупка по другой цене не перевешивает остальные. */
const priceOf = (kind: Kind, items: PurchaseItem[]) => (itemsTotal(items) * pricePer(kind)) / amountOf(items);
/** То же в целых грошах. */
export const unitPrice = (kind: Kind, items: PurchaseItem[]) => Math.round(priceOf(kind, items));

type Goods = { yarns: Yarn[]; materials: Material[] };
/** К какой линии относится каждый товар вида. Цвета пряжи делим по моделям, марки материалов не делим. */
const lineNames = ({ yarns, materials }: Goods, kind: PricedKind) =>
  new Map(
    kind === "yarn"
      ? yarns.filter((y) => y.brand === PRICED_BRAND).map((y) => [y.id, y.model])
      : materials.filter((m) => m.kind === kind).map((m) => [m.id, kind]),
  );

/** Первый и последний день, без них за всё время. */
type Period = { from?: string; to?: string };
/** Средняя цена за pricePer по покупкам, которые выбрал isOurs. Гроши не округлены: цену ещё умножают на расход.
 *  null: покупок не было. */
function averageOf(
  purchases: Purchase[],
  kind: Kind,
  { from = "", to }: Period,
  isOurs: (i: PurchaseItem) => boolean,
): number | null {
  const items = purchases
    .filter((p) => p.bought_on >= from && (!to || p.bought_on <= to))
    .flatMap((p) => p.items)
    .filter((i) => isPaid(i) && isOurs(i));
  return items.length ? priceOf(kind, items) : null;
}

/** Средняя цена вида, все фирмы и марки вместе. */
export function averagePrice(
  { purchases, materials }: { purchases: Purchase[]; materials: Pick<Material, "id" | "kind">[] },
  kind: Kind,
  period: Period = {},
): number | null {
  const kindOf = kindFinder(materials);
  return averageOf(purchases, kind, period, (i) => kindOf(i) === kind);
}

/** Средняя цена модели пряжи, все цвета вместе. */
export function modelPrice(
  { purchases, yarns }: { purchases: Purchase[]; yarns: Yarn[] },
  yarn: Yarn,
  period: Period = {},
): number | null {
  const ids = new Set(yarns.filter((y) => sameModel(y, yarn)).map((y) => y.id));
  return averageOf(purchases, "yarn", period, (i) => i.yarn_id !== null && ids.has(i.yarn_id));
}

/** Сколько стоит найденное сверх учёта: по средней цене закупок модели пряжи или вида материала, в грошах.
 *  Инструменты бывают слишком разные, у них цена своя. qty: граммы пряжи и клея, остальное в единицах склада. null: закупок не было. */
export function foundCost(
  s: { purchases: Purchase[]; materials: Pick<Material, "id" | "kind">[]; yarns: Yarn[] },
  what: { yarn: Yarn } | { material: Pick<Material, "id" | "kind"> },
  qty: number,
): number | null {
  const kind = "yarn" in what ? "yarn" : what.material.kind;
  const price =
    "yarn" in what
      ? modelPrice(s, what.yarn)
      : what.material.kind === "tool"
        ? averageOf(s.purchases, "tool", {}, (i) => i.material_id === what.material.id)
        : averagePrice(s, kind);
  return price === null ? null : Math.round((price * qty) / pricePer(kind));
}

/** Линии цен вида, по порядку первой покупки. */
export function priceHistory(purchases: Purchase[], goods: Goods, kind: PricedKind): PriceLine[] {
  const names = lineNames(goods, kind);
  const bought = purchases
    .flatMap((p) =>
      p.items.map((item) => ({ date: p.bought_on, item, name: names.get(item.yarn_id ?? item.material_id ?? "") })),
    )
    .filter((x) => x.name !== undefined && isPaid(x.item))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name!.localeCompare(b.name!));

  return [...groupBy(bought, (x) => x.name!)].map(([name, rows]) => {
    const points = [...groupBy(rows, (x) => x.date)].map(([date, sameDay]) => {
      const items = sameDay.map((x) => x.item);
      return {
        date,
        price: unitPrice(kind, items),
        amount: sumOf(items, kind === "yarn" ? (i) => i.qty : size),
        total: sumOf(items, (i) => i.total),
      };
    });
    const average = priceOf(
        kind,
        rows.map((x) => x.item),
      ),
      last = points.at(-1)!;
    return {
      name,
      points,
      average: Math.round(average),
      last,
      min: points.reduce((a, b) => (b.price <= a.price ? b : a)),
      max: points.reduce((a, b) => (b.price >= a.price ? b : a)),
      change: points.length > 1 ? percentChange(last.price, average) : null,
    };
  });
}
