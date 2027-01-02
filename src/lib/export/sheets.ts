// Тот же документ таблицами: лист на раздел, русские заголовки, вместо ссылок названия.
import { RUG_STEPS } from "../../../shared/domain";
import { type Key, t } from "../../i18n";
import { dayOf } from "../period";
import { dueDate } from "../production";
import type { Unit } from "../../../shared/exchange";
import type { Everything, ExportDocument } from "./document";
import type { Cell, ColumnType, Sheet } from "./xlsx";

type ColumnKey = Extract<Key, `col.${string}`> extends `col.${infer K}` ? K : never;
type Col<T> = [key: ColumnKey, value: (row: T) => Cell | undefined, type?: ColumnType];
type Row<K extends keyof Everything> = Everything[K][number];

const yesNo = (v: boolean) => t(v ? "yes" : "no");
const unitName = (u: Unit) => t(`xunit.${u}`);
const lowest = (prices: number[]) => (prices.length ? Math.min(...prices) : null);
const table = <T>(name: Key, rows: T[], columns: Col<T>[]): Sheet => ({
  name: t(name),
  columns: columns.map(([key, , type = "text"]) => ({ title: t(`col.${key}`), type })),
  rows: rows.map((row) => columns.map(([, value]) => value(row) ?? null)),
});

export function toSheets(doc: ExportDocument): Sheet[] {
  const byId = <T extends { id: string }>(list: T[] = []) => new Map(list.map((x) => [x.id, x]));
  const shops = byId(doc.shops),
    yarns = byId(doc.yarns),
    rugs = byId(doc.rugs),
    canvases = byId(doc.canvases),
    frames = byId(doc.frames);
  /** «2026-12-24T21:05:00» в поясе из документа. */
  const local = (at: string | null) =>
    at && new Date(at).toLocaleString("sv-SE", { timeZone: doc.timeZone }).replace(" ", "T");
  const localDay = (at: string | null) => at && dayOf(local(at)!);

  type Product = { kindName: string; name: string; yarnId: string | null };
  const product: Col<Product>[] = [
    ["kind", (x) => x.kindName],
    ["name", (x) => x.name],
    ["brand", (x) => yarns.get(x.yarnId ?? "")?.brand],
    ["model", (x) => yarns.get(x.yarnId ?? "")?.model],
    ["color", (x) => yarns.get(x.yarnId ?? "")?.color],
    ["colorName", (x) => yarns.get(x.yarnId ?? "")?.colorName],
  ];
  const amount: Col<{ quantity: number; unit: Unit }>[] = [
    ["quantity", (x) => x.quantity, "number"],
    ["unit", (x) => unitName(x.unit)],
  ];
  const size: Col<{ widthCm: number | null; lengthCm: number | null }>[] = [
    ["width", (x) => x.widthCm, "number"],
    ["length", (x) => x.lengthCm, "number"],
  ];
  const workSize: Col<{ workWidthCm: number; workLengthCm: number }>[] = [
    ["workWidth", (x) => x.workWidthCm, "number"],
    ["workLength", (x) => x.workLengthCm, "number"],
  ];

  // Одна строка это один товар. Дата и магазин повторяются, чтобы работали фильтры и сводные таблицы.
  const purchases = () => {
    const rows = doc.purchases!.flatMap((p) =>
      p.items.map((item) => ({ ...item, p, shop: shops.get(p.shopId ?? "") })),
    );
    return table("sheet.purchases", rows, [
      ["date", (x) => x.p.date, "date"],
      ["shop", (x) => x.shop?.name],
      ["platform", (x) => x.shop?.platformName],
      ...product,
      ...amount,
      ["packGrams", (x) => x.packGrams, "number"],
      ["total", (x) => x.total, "money"],
      ["unitPrice", (x) => x.unitPrice, "money"],
      ["pricePer", ({ unitPricePer: { quantity, unit } }) => (quantity === 1 ? "" : `${quantity} `) + unitName(unit)],
      ["inStock", (x) => yesNo(x.p.addedToStock && !x.isService)],
      ["comment", (x) => x.p.comment],
      ["addedBy", (x) => x.p.addedBy],
    ]);
  };
  const stock = () =>
    table("sheet.stock", doc.stock!, [
      ...product,
      ...amount,
      ["wholePacks", (x) => x.wholePacks, "number"],
      ["openPacks", (x) => x.openPacks, "number"],
      ["inWork", (x) => x.skeinsInWork, "number"],
      ["minimum", (x) => x.minimum?.quantity, "number"],
      ["minimumUnit", (x) => x.minimum && unitName(x.minimum.unit)],
    ]);
  const rugList = () =>
    table("sheet.rugs", doc.rugs!, [
      ["rug", (r) => r.name],
      ["stage", (r) => r.stageName],
      ["status", (r) => r.statusName],
      ...size,
      ["area", (r) => r.areaCm2, "number"],
      ["canvas", (r) => canvases.get(r.canvasId ?? "")?.number, "number"],
      ["yarnGrams", (r) => r.yarnGrams, "number"],
      ["backingM2", (r) => r.backingM2, "number"],
      ["hasBacking", (r) => (r.hasBacking === null ? null : yesNo(r.hasBacking))],
      ["listed", (r) => (r.stage === "listed" ? r.listings.map((x) => x.platformName ?? "?").join(", ") : null)],
      ["listPrice", (r) => (r.stage === "listed" ? lowest(r.listings.flatMap((x) => x.price ?? [])) : null), "money"],
      // Последний раз, когда ковёр попал на этап.
      ...RUG_STEPS.map((step): Col<Row<"rugs">> => [
        `since.${step}`,
        (r) => localDay(r.stageHistory.findLast((x) => x.stage === step)?.at ?? null),
        "date",
      ]),
      ["giftedOn", (r) => r.giftedOn, "date"],
      ["giftComment", (r) => r.giftComment],
      ["homeOn", (r) => r.homeOn, "date"],
      ["homeComment", (r) => r.homeComment],
      ["materialCost", (r) => r.materialCost, "money"],
      ["costMissing", (r) => r.materialCostMissing.map((x) => t(`kind.${x}`)).join(", ") || null],
      ["ownCost", (r) => r.ownCost, "money"],
      ["usageCost", (r) => r.usageCost, "money"],
      ["profit", (r) => r.profit, "money"],
      ["mockup", (r) => yesNo(r.hasMockup)],
      ["photo", (r) => yesNo(r.hasPhoto)],
    ]);
  const usageList = () => {
    const rows = doc.rugs!.flatMap((r) => r.usage.map((x) => ({ ...x, rug: r.name })));
    return table("sheet.usage", rows, [
      ["rug", (x) => x.rug],
      ...product,
      ...amount,
      ["cost", (x) => x.cost, "money"],
      ["pricedOn", (x) => x.pricedOn, "date"],
    ]);
  };
  const canvasList = (name: Key, isOnFrame: boolean) => {
    const rugsOn = (id: string) => doc.rugs!.filter((r) => r.canvasId === id);
    return table(
      name,
      doc.canvases!.filter((c) => c.isOnFrame === isOnFrame),
      [
        ["canvas", (c) => c.number, "number"],
        ["frame", (c) => frames.get(c.frameId)?.name],
        ["stretched", (c) => c.stretchedOn, "date"],
        ...(isOnFrame
          ? []
          : ([
              ["ended", (c) => localDay(c.endedAt), "date"],
              ["endedAs", (c) => c.endedAs && t(`end.${c.endedAs}`)],
              ["endedBy", (c) => c.endedBy],
            ] satisfies Col<Row<"canvases">>[])),
        ...size,
        ...workSize,
        [
          "rugs",
          (c) =>
            rugsOn(c.id)
              .map((r) => r.name)
              .join(", ") || null,
        ],
        ["yarnGrams", (c) => rugsOn(c.id).reduce((n, r) => n + r.yarnGrams, 0), "number"],
        ["glueGrams", (c) => c.glueGrams, "number"],
        ["mockup", (c) => yesNo(c.hasMockup)],
      ],
    );
  };

  if (doc.scope === "purchases") return [purchases()];
  if (doc.scope === "stock") return [stock(), rugList(), canvasList("sheet.canvases", true)];
  return [
    purchases(),
    stock(),
    table("sheet.shops", doc.shops!, [
      ["shop", (x) => x.name],
      ["platform", (x) => x.platformName],
      ["url", (x) => x.url],
      ["kinds", (x) => x.kinds.map((k) => t(`kind.${k}`)).join(", ") || null],
      ["comment", (x) => x.comment],
    ]),
    rugList(),
    table("sheet.sales", doc.sales!, [
      ["date", (x) => x.date, "date"],
      ["rug", (x) => rugs.get(x.rugId)?.name],
      ["saleStatus", (x) => t(`sale.${x.status}`)],
      ["price", (x) => x.price, "money"],
      ["platform", (x) => x.platform],
      ["fee", (x) => x.fee, "money"],
      ["shipping", (x) => x.shipping, "money"],
      ["comment", (x) => x.comment],
      ["returnedOn", (x) => x.returnedOn, "date"],
      ["returnComment", (x) => x.returnComment],
    ]),
    table("sheet.ads", doc.ads!, [
      ["date", (x) => x.date, "date"],
      ["rug", (x) => x.rugName],
      ["platform", (x) => x.platform],
      ["adType", (x) => x.typeName],
      ["adStatus", (x) => x.statusName],
      ["days", (x) => x.days, "number"],
      ["cost", (x) => x.cost, "money"],
      ["comment", (x) => x.comment],
    ]),
    table("sheet.writeOffs", doc.writeOffs!, [
      ["date", (x) => x.date, "date"],
      ...product,
      ...amount,
      ["cause", (x) => x.cause],
      ["manual", (x) => t(x.isManual ? "off.manual" : "off.auto")],
      ["rug", (x) => rugs.get(x.rugId ?? "")?.name],
      ["canvas", (x) => canvases.get(x.canvasId ?? "")?.number, "number"],
      ["comment", (x) => x.comment],
      ["user", (x) => x.user],
    ]),
    table("sheet.frames", doc.frames!, [
      ["frame", (f) => f.name],
      ...size,
      ...workSize,
      ["removed", (f) => yesNo(f.isRemoved)],
    ]),
    canvasList("sheet.canvases", true),
    canvasList("sheet.archive", false),
    table("sheet.plan", doc.purchasePlan!, [
      ...product,
      ["minimum", (x) => x.minimum.quantity, "number"],
      ["order", (x) => x.order?.quantity, "number"],
      ["unit", (x) => unitName(x.minimum.unit)],
    ]),
    table("sheet.production", doc.productionPlans!, [
      ["event", (x) => x.event],
      ["due", (x) => dueDate(x.due)],
      ["rugIdea", (x) => x.rug],
      ["leadDays", (x) => x.leadDays, "number"],
      ["doneOn", (x) => x.doneOn, "date"],
      ["yearly", (x) => yesNo(x.isYearly)],
    ]),
    table("sheet.norms", doc.rugNorms!, [["kind", (x) => x.kindName], ...amount]),
    usageList(),
    table("sheet.yarns", doc.yarns!, [
      ["brand", (y) => y.brand],
      ["model", (y) => y.model],
      ["color", (y) => y.color],
      ["colorName", (y) => y.colorName],
      ["hex", (y) => y.colorHex],
      ["skeinGrams", (y) => y.skeinGrams, "number"],
      ["skeinMeters", (y) => y.skeinMeters, "number"],
      ["inCatalog", (y) => yesNo(y.isInCatalog)],
    ]),
    table("sheet.history", doc.history!, [
      ["number", (e) => e.number, "number"],
      ["time", (e) => local(e.at), "time"],
      ["user", (e) => e.user],
      ["action", (e) => e.text],
      ["undone", (e) => yesNo(e.isUndone)],
    ]),
  ];
}
