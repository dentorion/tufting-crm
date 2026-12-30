// Почему списано: общее для журнала на складе и экспорта.
import type { SpendEvent } from "../../shared/events";
import type { State, WriteOff } from "../../shared/types";
import { t } from "../i18n";

const MANUAL: SpendEvent[] = ["stock.writeoff", "stock.recount", "skein.adjust"];
export const isManual = (w: WriteOff) => MANUAL.includes(w.type);

/** Перед проклейкой банка весила меньше, чем в прошлый раз. На полотно эта разница не идёт. */
const isGlueFix = (w: WriteOff) => (w.type === "canvas.glue" || w.type === "canvas.unframe") && !w.canvas_id;

/** Причина или работа: «Брак», «Проклейка». */
export const causeText = (w: WriteOff) =>
  w.reason ? t(`off.reason.${w.reason}`) : t(isGlueFix(w) ? "off.glueFix" : `off.${w.type}`);

/** То же, а после двоеточия ковёр, полотно и комментарий. */
export function reasonText(s: State, w: WriteOff): string {
  const rug = s.rugs.find((r) => r.id === w.rug_id),
    canvas = s.canvases.find((c) => c.id === w.canvas_id);
  return [
    causeText(w),
    rug ? `«${rug.name}»` : canvas && t("home.canvas", { n: canvas.number }).toLowerCase(),
    w.comment,
  ]
    .filter(Boolean)
    .join(": ");
}
