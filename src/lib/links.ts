// Адреса разделов. Кто ссылается и кто открывает, берут их отсюда, поэтому ссылка всегда попадает в свой раздел.
import { isOnFrame, type Kind, KINDS, RUG_KINDS, type RugKind, type RugStep, stepOf } from "../../shared/domain";
import type { Canvas, Rug } from "../../shared/types";
import { isPeriod } from "./period";

/** Этапы, у которых есть свой список на складе. Пока ковёр на полотне, он живёт в «Раме». */
export const RUG_VIEWS = ["wait_shear", "shearing", "ready", "listed", "sold", "gifted"] as const satisfies RugStep[];
export type RugView = (typeof RUG_VIEWS)[number];
export const STOCK_TABS = ["materials", "rugs", "tools", "plan", "writeoffs"] as const;
type StockTab = (typeof STOCK_TABS)[number];

/** Весь период в адресе рапорта: пустая часть адреса значила бы, что период не выбран. */
const ALL_TIME = "all";
export const REPORT_VIEWS = ["money", "materials", "stock"] as const;
type ReportView = (typeof REPORT_VIEWS)[number];
const reportPath = (period: string, view: ReportView) =>
  [period || ALL_TIME, view === "money" ? "" : view].filter(Boolean).join("/");
export const reportView = (name?: string): ReportView => find(REPORT_VIEWS, name) ?? "money";
/** Период из адреса рапорта. undefined: его там нет или он с ошибкой. */
export const reportPeriod = (part = "") => (part === ALL_TIME ? "" : part && isPeriod(part) ? part : undefined);

/** Как открыть раздел: за какой период показать записи. back: рапорт, из которого пришли, туда можно вернуться. */
export type Visit = { period: string; back?: string };
/** Раздел с записями за период. */
export const inPeriod = (href: string, period: string) =>
  period ? `${href}?${new URLSearchParams({ period })}` : href;
/** Раздел с записями рапорта. period: за какой период их показать, report: период самого рапорта. */
export const fromReport = (href: string, period: string, report: string, view: ReportView = "money") =>
  `${href}?${new URLSearchParams({ period, report: reportPath(report, view) })}`;
export function readVisit(query = ""): Visit | undefined {
  const params = new URLSearchParams(query),
    period = params.get("period") ?? "",
    [part, view] = (params.get("report") ?? "").split("/"),
    report = reportPeriod(part);
  if (!isPeriod(period)) return undefined;
  if (report !== undefined) return { period, back: links.report(report, reportView(view)) };
  return period ? { period } : undefined;
}

/** Конец адреса «Плана производства», который открывает новую запись. */
export const NEW_PLAN = "new";

/** Конец адреса «Склад → Пряжа», который оставляет только остатки. */
export const LEFTOVERS = "left";

export const links = {
  home: "#home",
  purchases: (kind: Kind) => `#buy/${kind}`,
  materials: (kind: RugKind) => `#stock/${kind}`,
  leftovers: `#stock/yarn/${LEFTOVERS}`,
  /** rugId: к какому ковру прокрутить список. */
  rugs: (view: RugView, rugId?: string) => ["#stock", view, rugId].filter(Boolean).join("/"),
  plan: "#stock/plan",
  /** rugId: какой ковёр, взятый домой, показать в журнале. */
  writeOffs: (rugId: string) => `#stock/writeoffs/${rugId}`,
  /** Списания одного вида. */
  writeOffsOf: (kind: Kind) => `#stock/writeoffs/${kind}`,
  history: "#more/history",
  norms: "#more/norms",
  ads: "#more/ads",
  /** Период в адресе: «Назад» из списка записей возвращает к тому же рапорту. */
  report: (period: string, view: ReportView = "money") => `#more/reports/${reportPath(period, view)}`,
  rugAds: (rugId: string) => `#more/ads/${rugId}`,
  production: "#more/production",
  /** id: какую запись открыть, или NEW_PLAN. */
  productionPlan: (id: string) => `#more/production/${id}`,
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
/** Где ковёр сейчас: список на складе, у взятого домой «Списания», у остальных рама или архив. */
export function rugPlace(rug: Rug, canvas?: Canvas) {
  const view = rugView(rug);
  if (view) return links.rugs(view, rug.id);
  return rug.home_on ? links.writeOffs(rug.id) : rugOrigin(rug, canvas);
}

const find = <T extends string>(list: readonly T[], name?: string) => list.find((x) => x === name);

/** Что открыть на складе по части адреса после #stock/: вкладку, вид материала или этап ковра. */
export function stockPlace(name?: string): { tab: StockTab; kind: Kind; view: RugView } {
  const kind = find(RUG_KINDS, name),
    view = find(RUG_VIEWS, name);
  return {
    tab: view ? "rugs" : (find(STOCK_TABS, name) ?? "materials"),
    kind: kind ?? "yarn",
    view: view ?? "wait_shear",
  };
}
/** Вид закупок или списаний по части адреса: #buy/yarn, #stock/writeoffs/yarn. */
export const purchaseKind = (name?: string) => find(KINDS, name);
