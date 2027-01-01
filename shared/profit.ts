// Прибыль с проданного ковра. Не путать с сальдо рапорта: там все траты периода, а здесь только то, что ушло на этот ковёр.
import { spentOnAds } from "./ads";
import { materialsOf, type RugCosts } from "./costs";
import { sumOf } from "./sum";
import type { Rug, State } from "./types";

type Records = RugCosts & Pick<State, "sales" | "ads">;
export type Profit = {
  price: number;
  /** null: сколько ушло пряжи, не указали или у неё нет цены. Тогда и прибыль неизвестна. */
  materials: ReturnType<typeof materialsOf>;
  /** null: при продаже не указали. */
  fee: number | null;
  shipping: number | null;
  /** Вся оплаченная реклама ковра, и та, что была до возврата. */
  ads: number;
  total: number | null;
  /** Материалы посчитаны не все или примерно. */
  isApprox: boolean;
};

/** null: ковёр не продан. Доставка прошлой, возвращённой продажи сюда не входит, она остаётся только в тратах рапорта. */
export function profitOf(s: Records, rug: Rug): Profit | null {
  const sale = s.sales.find((x) => x.rug_id === rug.id && !x.returned_on);
  if (rug.stage !== "sold" || !sale) return null;
  const { price, fee, shipping } = sale,
    ads = spentOnAds(s.ads.filter((ad) => ad.rug_id === rug.id)),
    found = materialsOf(s, rug),
    // Без пряжи, главного в ковре, прибыль вышла бы сильно завышенной.
    materials = found && found.total !== null && !found.missing.includes("yarn") ? found : null;
  return {
    ...{ price, materials, fee, shipping, ads },
    total: materials && price - materials.total! - (fee ?? 0) - (shipping ?? 0) - ads,
    isApprox: !!materials && (materials.isApprox || materials.missing.length > 0),
  };
}

/** Сколько ковров показать с каждого края. */
const EDGE = 3;
/** Прибыль ковров, проданных в периоде. sold: сколько продано, count: у скольких прибыль известна.
 *  best и worst без повторов: когда ковров мало, их делят пополам. */
export function profitsOn(s: Records, isIn: (day: string) => boolean) {
  const sold = s.rugs.filter((r) => r.stage === "sold" && isIn(r.sold_on!));
  const known = sold
    .flatMap((rug) => {
      const profit = profitOf(s, rug);
      return profit?.total == null ? [] : [{ rug, total: profit.total, isApprox: profit.isApprox }];
    })
    .sort((a, b) => b.total - a.total);
  const total = sumOf(known, (x) => x.total),
    half = known.length / 2;
  return {
    ...{ sold: sold.length, count: known.length, total },
    average: known.length ? Math.round(total / known.length) : null,
    isApprox: known.some((x) => x.isApprox),
    best: known.slice(0, Math.min(EDGE, Math.ceil(half))),
    worst: [...known].reverse().slice(0, Math.min(EDGE, Math.floor(half))),
  };
}
