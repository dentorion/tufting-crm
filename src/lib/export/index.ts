import { request } from "../api";
import { today } from "../format";
import { exportDocument, type ExportOptions } from "./document";
import type { ExportSource } from "../../../shared/types";
import { toSheets } from "./sheets";
import { xlsx } from "./xlsx";

export { currentRugs, stock } from "./document";
export type Format = "xlsx" | "json";

const FILE_SCOPE = { all: "vse", purchases: "zakupki", stock: "sklad" };
const MIME = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  json: "application/json",
};

/** «tufting-crm-zakupki-2026-12-30.xlsx». Выбранный период стоит перед датой выгрузки. */
function exportFile(src: ExportSource, format: Format, options: ExportOptions): { name: string; blob: Blob } {
  const { scope, period } = options,
    doc = exportDocument(src, options),
    name = ["tufting-crm", FILE_SCOPE[scope], scope === "purchases" && period && `za-${period}`, today()];
  return {
    name: `${name.filter(Boolean).join("-")}.${format}`,
    blob: new Blob([format === "json" ? JSON.stringify(doc, null, 2) : xlsx(toSheets(doc))], { type: MIME[format] }),
  };
}

const KEEP_MS = 60_000;
/** Отдаёт файл браузеру. Работает и по http в домашней сети: файл уже на устройстве. */
function download({ name, blob }: { name: string; blob: Blob }) {
  const url = URL.createObjectURL(blob),
    a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  // Телефон может начать запись не сразу.
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
}

/** Берёт свежие данные с сервера и сразу скачивает файл. */
export const exportNow = async (format: Format, options: ExportOptions) =>
  download(exportFile(await request<ExportSource>("export"), format, options));
