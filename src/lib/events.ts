import type { HistoryEvent, FieldChange } from "../../shared/types";
import { t } from "../i18n";
import { area, day, grams, qty, usedQty, zl } from "./format";
import { dueDate } from "./production";

/** «цена 350,00 zł → 300,00 zł». */
function changeText({ field, from, to }: FieldChange): string {
  const show = (v: FieldChange["from"]) => {
    if (v === null || v === "") return t("ev.change.empty");
    if (typeof v === "number") return zl(v);
    return field === "sold_on" ? day(v) : v;
  };
  return `${t(`ev.change.${field}`)} ${show(from)} → ${show(to)}`;
}

/** Подпись события для истории: шаблон «ev.<тип>» и подробности действия. */
export function eventText(e: HistoryEvent): string {
  const { data } = e;
  if (e.type === "undo") return t("ev.undo", { what: eventText({ ...e, type: data.type! }) });

  const words: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(data)) if (typeof v === "string" || typeof v === "number") words[k] = v;
  if (data.kind && data.qty !== undefined)
    words.qty = (e.type === "stock.writeoff" ? usedQty : qty)(data.kind, data.qty);
  if (e.type.startsWith("item.")) words.note = data.service ? "" : `: ${words.qty}`;
  if (e.type.startsWith("item.") && data.comment) words.note += `${data.service ? ": " : ", "}${data.comment}`;
  if (e.type === "purchase.edit" || e.type === "color.edit") words.note = "";
  if (e.type === "stock.recount") {
    words.from = usedQty(data.kind!, Number(data.from));
    words.to = usedQty(data.kind!, Number(data.to));
    words.note = (data.cost ? t("ev.foundNote", { c: zl(data.cost) }) : "") + (data.comment ? `: ${data.comment}` : "");
  }
  // У старых записей площадки нет.
  if (e.type === "rug.list" || e.type === "rug.relist") words.note = data.platforms ? `: ${data.platforms}` : "";
  if (e.type === "rug.spoil") words.note = data.comment ? `: ${data.comment}` : "";
  if (e.type === "canvas.unframe" || e.type === "canvas.glue") {
    const glue = data.grams ? t("ev.glueNote", { g: grams(Number(data.grams)) }) : "";
    // Снято с рамы после записанной проклейки: вес уже есть в прошлой строке истории.
    words.note = data.no_weight || (e.type === "canvas.glue" && !glue) ? t("ev.noGlueNote") : glue;
  }
  if (data.step)
    words.note =
      data.step === "sold" ? t("ev.enter.sold", { p: zl(data.price!) }) : t(`enter.${data.step}`).toLowerCase();
  if (data.price !== undefined) words.price = zl(data.price);
  if (data.prices)
    words.price = data.prices.map((x) => `${x.price === null ? t("rug.noPrice") : zl(x.price)} (${x.name})`).join(", ");
  if (data.norms)
    words.note = data.norms
      .map((n) => `${t(`kind.${n.kind}`)} ${n.qty === null ? t("ev.change.empty") : usedQty(n.kind, n.qty)}`)
      .join(", ");
  if (e.type === "usage.save")
    words.note =
      data.own_cost !== undefined
        ? t("ev.usage.memory", { c: zl(data.own_cost) })
        : data.grams
          ? t("ev.usage.yarn", { g: grams(Number(data.grams)) })
          : "";
  if (e.type.startsWith("ad.")) {
    words.note = data.rug ? t("ev.ad.rug", words) : "";
    words.platform ??= t("ad.noPlatform").toLowerCase();
  }
  if (data.ad_status) {
    words.from = t(`ad.status.${data.ad_status.from}`).toLowerCase();
    words.to = t(`ad.status.${data.ad_status.to}`).toLowerCase();
  }
  if (data.changes)
    words.note = data.changes
      .map(changeText)
      .reduce((note, x) => note + (note ? ", " : ": ") + x, String(words.note ?? ""));
  if (data.date) words.date = day(data.date);
  if (data.due) words.due = dueDate(data.due);
  if (e.type === "production.done") words.note = data.next ? t("ev.nextNote", { due: dueDate(data.next) }) : "";
  if (e.type === "rug.finish") words.note = t(data.has_backing ? "back.now" : "back.later").toLowerCase();

  if (e.type === "rug.edit")
    words.note =
      data.area_cm2 === undefined
        ? ""
        : data.area_cm2
          ? t("ev.areaNote", { a: area(data.area_cm2) })
          : t("ev.areaNone");
  if (e.type === "rug.edit" && data.from !== data.rug) return t("ev.rug.rename", words);
  if ((e.type === "rug.list" || e.type === "rug.relist") && !words.price) return t("ev.rug.list_free", words);
  if (e.type === "frame.remove" && data.number) return t("ev.frame.remove_busy", words);
  if (e.type === "canvas.glue" && data.more) return t("ev.canvas.glue_more", words);
  return t(`ev.${e.type}`, words);
}
