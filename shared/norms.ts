// Примерная себестоимость ковра 80 × 80 см: расход из «Ещё → Расход на ковёр», умноженный на среднюю цену.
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

/** Стоимость материалов одного ковра. to: последний день закупок, по которым считаем цену. */
export function rugCost(
  s: { purchases: Purchase[]; materials: Material[]; rug_norms: RugNorm[] },
  to: string,
): { of: Record<RugKind, number | null>; total: number | null } {
  const of = Object.fromEntries(
    RUG_KINDS.map((kind) => {
      const norm = s.rug_norms.find((n) => n.id === kind);
      return [kind, usageCost(kind, norm?.qty, averagePrice(s, kind, { to }))];
    }),
  ) as Record<RugKind, number | null>;
  return { of, total: fullSum(Object.values(of)) };
}
