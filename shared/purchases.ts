import { sumOf } from "./sum";
import type { Purchase, PurchaseItem } from "./types";

/** Суммы в грошах. */
export const itemsTotal = (items: PurchaseItem[]) => sumOf(items, (i) => i.total);

/** Сколько потрачено в закупках. isCounted: какие товары считать, остальные из тех же закупок в сумму не идут. */
export const spentOn = (purchases: Purchase[], isCounted: (i: PurchaseItem) => boolean = () => true) =>
  itemsTotal(purchases.flatMap((p) => p.items.filter(isCounted)));
