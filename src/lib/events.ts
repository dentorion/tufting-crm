import type { HistoryEvent } from "../../shared/types";
import { type Key, t } from "../i18n";
import { day, grams, qty, usedQty, zl } from "./format";

/** Подпись события для истории: шаблон «ev.<тип>» и подробности действия. */
export function eventText(e: HistoryEvent): string {
  const { data } = e;
  if (e.type === "undo") return t("ev.undo", { what: eventText({ ...e, type: data.type! }) });

  const words: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(data)) if (typeof v === "string" || typeof v === "number") words[k] = v;
  if (data.kind && data.qty !== undefined)
    words.qty = (e.type === "stock.writeoff" ? usedQty : qty)(data.kind, data.qty);
  if (e.type === "rug.spoil") words.note = data.comment ? `: ${data.comment}` : "";
  if (e.type === "canvas.unframe") words.note = data.grams ? t("ev.glueNote", { g: grams(Number(data.grams)) }) : "";
  if (data.price !== undefined) words.price = zl(data.price);
  if (data.date) words.date = day(data.date);
  if (e.type === "rug.finish") words.note = t(data.has_backing ? "back.now" : "back.later").toLowerCase();

  const withCanvas = e.type === "frame.remove" && data.number;
  return t(withCanvas ? "ev.frame.remove_busy" : (`ev.${e.type}` as Key), words);
}
