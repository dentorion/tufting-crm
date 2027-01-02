// Примерная себестоимость ковра 80 × 80 см: расход из «Ещё → Расход на ковёр», умноженный на среднюю цену за год.
import { yearBefore } from "./days";
import { RUG_KINDS, type RugKind } from "./domain";
import { averagePrice, pricePer } from "./prices";
import type { Material, Purchase, RugNorm } from "./types";

/** Гроши за расход. price: за pricePer вида, как в averagePrice. null: расход не задан или цены ещё нет. */
export function usageCost(kind: RugKind, qty: number | undefined, price: number | null): number | null {
  if (qty === 0) return 0;
  return qty === undefined || price === null ? null : Math.round((price * qty) / pricePer(kind));
}

/** Стоимость по норме и средней цене за всё время. null: нормы или цены нет. */
export function normCost(
  s: { purchases: Purchase[]; materials: Pick<Material, "id" | "kind">[]; rug_norms: RugNorm[] },
  kind: RugKind,
): number | null {
  return usageCost(kind, s.rug_norms.find((n) => n.id === kind)?.qty, averagePrice(s, kind));
}

/** Сумма, только если известны все слагаемые: неполная выглядела бы как готовая. */
export const fullSum = (costs: (number | null)[]): number | null =>
  costs.reduce((sum, c) => (sum === null || c === null ? null : sum + c), 0);

/** Средняя цена закупок за 12 месяцев до дня to. За год не покупали: цена за всё время, isOld. null: закупок не было. */
export function yearPrice(
  s: { purchases: Purchase[]; materials: Pick<Material, "id" | "kind">[] },
  kind: RugKind,
  to: string,
): { price: number | null; isOld: boolean } {
  const recent = averagePrice(s, kind, { from: yearBefore(to), to }),
    price = recent ?? averagePrice(s, kind, { to });
  return { price, isOld: recent === null && price !== null };
}

/** Стоимость материалов одного ковра. to: последний день закупок, по которым считаем цену. */
export function rugCost(
  s: { purchases: Purchase[]; materials: Material[]; rug_norms: RugNorm[] },
  to: string,
): { of: Record<RugKind, number | null>; total: number | null } {
  const of = Object.fromEntries(
    RUG_KINDS.map((kind) => {
      const norm = s.rug_norms.find((n) => n.id === kind);
      return [kind, usageCost(kind, norm?.qty, yearPrice(s, kind, to).price)];
    }),
  ) as Record<RugKind, number | null>;
  return { of, total: fullSum(Object.values(of)) };
}
