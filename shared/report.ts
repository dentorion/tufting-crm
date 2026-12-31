// Рапорт за период: сколько пришло, сколько ушло и на что. Это движение денег, а не прибыль: пряжа, купленная впрок, вся в тратах.
import { spentOnAds } from "./ads";
import type { Kind } from "./domain";
import { kindFinder } from "./kinds";
import { sumOf } from "./sum";
import type { Rug, State } from "./types";

/** Выручка: сумма цен проданных ковров, одно правило для всех экранов. После возврата ковёр уже не продан и сюда не попадает.
 *  Комиссия и доставка цену не уменьшают, это траты. */
export const salesSum = (sold: Pick<Rug, "sold_price">[]) => sumOf(sold, (r) => r.sold_price!);

/** На что уходят деньги: виды закупок, реклама и то, что заплачено при продаже. */
export type Expense = Kind | "ads" | "fee" | "shipping";
type Records = Pick<State, "rugs" | "sales" | "purchases" | "materials" | "ads">;
type IsIn = (day: string) => boolean;

/** Траты по убыванию, без нулевых. */
function expensesIn(s: Records, isIn: IsIn): { what: Expense; sum: number }[] {
  const items = s.purchases.filter((p) => isIn(p.bought_on)).flatMap((p) => p.items),
    kindOf = kindFinder(s.materials);
  const sales = s.sales.filter((x) => isIn(x.sold_on));
  const sums = new Map<Expense, number>([
    ["ads", spentOnAds(s.ads.filter((ad) => isIn(ad.date)))],
    // Комиссию за возвращённый ковёр площадка не берёт, а посылка уже оплачена: её доставка остаётся тратой дня продажи.
    [
      "fee",
      sumOf(
        sales.filter((x) => !x.returned_on),
        (x) => x.fee ?? 0,
      ),
    ],
    ["shipping", sumOf(sales, (x) => x.shipping ?? 0)],
  ]);
  for (const i of items) {
    const kind = kindOf(i);
    sums.set(kind, (sums.get(kind) ?? 0) + i.total);
  }
  return [...sums]
    .map(([what, sum]) => ({ what, sum }))
    .filter((x) => x.sum > 0)
    .sort((a, b) => b.sum - a.sum);
}

/** Всё о периоде. balance: сальдо, продажи без трат. isIn: входит ли в него день записи. Подарок без даты виден только за всё время. */
export function reportOn(s: Records, isIn: IsIn) {
  const sold = s.rugs.filter((r) => r.stage === "sold" && isIn(r.sold_on!)),
    expenses = expensesIn(s, isIn);
  const sales = salesSum(sold),
    spent = sumOf(expenses, (x) => x.sum);
  return {
    ...{ sales, spent, balance: sales - spent },
    sold: sold.length,
    gifted: s.rugs.filter((r) => r.stage === "gifted" && isIn(r.gifted_on ?? "")).length,
    returned: s.sales.filter((x) => x.returned_on && isIn(x.returned_on)).length,
    expenses,
  };
}

/** Дни всех денежных записей. */
export const moneyDays = (s: Records) => [
  ...s.rugs.flatMap((r) => (r.stage === "sold" ? [r.sold_on!] : [])),
  ...s.sales.filter((x) => x.shipping).map((x) => x.sold_on),
  ...s.purchases.map((p) => p.bought_on),
  ...s.ads.map((ad) => ad.date),
];
