// Общее для двух видов импорта: наш ли это файл и как сказать, где он испорчен.
import { FORMAT, FORMAT_VERSION, SCOPES } from "../../shared/exchange";
import { AppError, must } from "../errors";
import { type Input, oneOf } from "../input";

export const isRecord = (v: unknown): v is Input => !!v && typeof v === "object" && !Array.isArray(v);
export const broken = (where: string): never => {
  throw new AppError("import_broken", where);
};
export const isWebLink = (url: string) => /^https?:\/\/[^\s]+$/i.test(url);

/** Наш ли это файл и можно ли из него что-то загрузить. */
export function envelope(doc: Input) {
  must(doc.format === FORMAT, "import_foreign");
  must(typeof doc.formatVersion === "number" && doc.formatVersion <= FORMAT_VERSION, "import_newer");
  const scope = oneOf(doc.scope, SCOPES);
  must(scope !== "stock", "import_partial");
  const exportedAt =
    typeof doc.exportedAt === "string" && Date.parse(doc.exportedAt) ? doc.exportedAt : broken("exportedAt");
  return { scope, exportedAt };
}
