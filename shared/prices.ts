// Как менялись цены материалов: одна точка это все покупки товара за один день.
import { GRAMS_PER_KG, type Kind, UNIT } from "./domain";
import type { Material, Purchase, PurchaseItem, Yarn } from "./types";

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

const sum = (items: PurchaseItem[], of: (i: PurchaseItem) => number) => items.reduce((n, i) => n + of(i), 0);
/** Граммы или см²: вес мотка или банки, умноженный на их число, либо сама площадь. */
const size = (i: PurchaseItem) => i.qty * (i.skein_g ?? i.can_g ?? 1);
/** Средняя цена с учётом размера: маленькая покупка по другой цене не перевешивает остальные. */
const priceOf = (kind: Kind, items: PurchaseItem[]) =>
  (sum(items, (i) => i.total) * (isPriced(kind) ? PRICE_PER[kind] : UNIT[kind])) / sum(items, size);
/** То же в целых грошах. Чего нет в PRICE_PER, то за штуку. */
export const unitPrice = (kind: Kind, items: PurchaseItem[]) => Math.round(priceOf(kind, items));

type Goods = { yarns: Yarn[]; materials: Material[] };
/** К какой линии относится каждый товар вида. Цвета пряжи делим по моделям, марки материалов не делим. */
const lineNames = ({ yarns, materials }: Goods, kind: PricedKind) =>
  new Map(
    kind === "yarn"
      ? yarns.filter((y) => y.brand === PRICED_BRAND).map((y) => [y.id, y.model])
      : materials.filter((m) => m.kind === kind).map((m) => [m.id, kind]),
  );

/** Линии цен вида, по порядку первой покупки. Подаренное и купленное за ноль не считаем. */
export function priceHistory(purchases: Purchase[], goods: Goods, kind: PricedKind): PriceLine[] {
  const names = lineNames(goods, kind);
  const bought = purchases
    .flatMap((p) =>
      p.items.map((item) => ({ date: p.bought_on, item, name: names.get(item.yarn_id ?? item.material_id ?? "") })),
    )
    .filter((x) => x.name !== undefined && x.item.total > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name!.localeCompare(b.name!));

  return [...groupBy(bought, (x) => x.name!)].map(([name, rows]) => {
    const points = [...groupBy(rows, (x) => x.date)].map(([date, sameDay]) => {
      const items = sameDay.map((x) => x.item);
      return {
        date,
        price: unitPrice(kind, items),
        amount: sum(items, kind === "yarn" ? (i) => i.qty : size),
        total: sum(items, (i) => i.total),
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
      change: points.length > 1 ? Math.round((last.price / average - 1) * 100) : null,
    };
  });
}
