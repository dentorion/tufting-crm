// Адреса разделов. Кто ссылается и кто открывает, берут их отсюда, поэтому ссылка всегда попадает в свой раздел.
import type { Kind, RugStep } from "../../shared/domain";
import { BUY_KINDS, STOCK_KINDS } from "./stock";

/** Этапы, у которых есть свой список на складе. Пока ковёр на полотне, он живёт в «Раме». */
export const RUG_VIEWS = ["wait_shear", "shearing", "ready", "listed", "sold"] as const satisfies RugStep[];
export type RugView = (typeof RUG_VIEWS)[number];
export const STOCK_TABS = ["materials", "rugs", "tools", "plan", "writeoffs"] as const;
export type StockTab = (typeof STOCK_TABS)[number];

export const links = {
  home: "#home",
  purchases: (kind: (typeof BUY_KINDS)[number]) => `#buy/${kind}`,
  materials: (kind: (typeof STOCK_KINDS)[number]) => `#stock/${kind}`,
  rugs: (view: RugView) => `#stock/${view}`,
  plan: "#stock/plan",
  history: "#more/history",
  archive: (canvasId: string) => `#more/archive/${canvasId}`,
  userIcon: "#more/settings/icon",
};

const find = <T extends string>(list: readonly T[], name?: string) => list.find((x) => x === name);

/** Что открыть на складе по части адреса после #stock/: вкладку, вид материала или этап ковра. */
export function stockPlace(name?: string): { tab: StockTab; kind: Kind; view: RugView } {
  const kind = find(STOCK_KINDS, name),
    view = find(RUG_VIEWS, name);
  return {
    tab: view ? "rugs" : (find(STOCK_TABS, name) ?? "materials"),
    kind: kind ?? "yarn",
    view: view ?? "wait_shear",
  };
}
/** Вид закупок по части адреса после #buy/. */
export const purchaseKind = (name?: string) => find(BUY_KINDS, name);
