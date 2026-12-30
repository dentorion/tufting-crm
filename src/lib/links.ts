// Адреса разделов. Кто ссылается и кто открывает, берут их отсюда, поэтому ссылка всегда попадает в свой раздел.
import { isOnFrame, type Kind, type RugStep, stepOf } from "../../shared/domain";
import type { Canvas, Rug } from "../../shared/types";
import { BUY_KINDS, STOCK_KINDS } from "./stock";

/** Этапы, у которых есть свой список на складе. Пока ковёр на полотне, он живёт в «Раме». */
export const RUG_VIEWS = ["wait_shear", "shearing", "ready", "listed", "sold", "gifted"] as const satisfies RugStep[];
export type RugView = (typeof RUG_VIEWS)[number];
export const STOCK_TABS = ["materials", "rugs", "tools", "plan", "writeoffs"] as const;
type StockTab = (typeof STOCK_TABS)[number];

export const links = {
  home: "#home",
  purchases: (kind: (typeof BUY_KINDS)[number]) => `#buy/${kind}`,
  materials: (kind: (typeof STOCK_KINDS)[number]) => `#stock/${kind}`,
  /** rugId: к какому ковру прокрутить список. */
  rugs: (view: RugView, rugId?: string) => ["#stock", view, rugId].filter(Boolean).join("/"),
  plan: "#stock/plan",
  history: "#more/history",
  norms: "#more/norms",
  ads: "#more/ads",
  rugAds: (rugId: string) => `#more/ads/${rugId}`,
  platforms: "#more/platforms",
  frames: "#frame",
  frame: (id: string) => `#frame/${id}`,
  /** rugId: какой ковёр выделить в записи полотна. */
  archive: (canvasId: string, rugId?: string) => ["#more/archive", canvasId, rugId].filter(Boolean).join("/"),
  /** Человека переключают в блоке «Работает», он в «Ещё» сверху. */
  who: "#more",
  yarnBrands: "#more/yarn",
  yarnBrand: (id: string) => `#more/yarn/${id}`,
};

/** Где сделан ковёр: рама, пока полотно на ней, потом запись в архиве. Ковёр внесли без полотна: идти некуда. */
export const rugOrigin = (rug: Rug, canvas?: Canvas) =>
  canvas && (isOnFrame(canvas) ? links.frame(canvas.frame_id) : links.archive(canvas.id, rug.id));
/** Список на складе, в котором ковёр сейчас. */
export const rugView = (rug: Rug) => RUG_VIEWS.find((view) => view === stepOf(rug));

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
