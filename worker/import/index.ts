// Импорт файла из «Экспорта»: здесь проверка без записи, сама запись в restore.ts и purchases.ts.
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import type { ImportCheck } from "../../shared/exchange";
import { readTables } from "../export";
import type { Input } from "../input";
import { envelope } from "./file";
import { readPurchases } from "./purchases";
import { checkTables, count, readSchema, withFoundMockups } from "./restore";

export { addPurchases } from "./purchases";
export { restore } from "./restore";

export async function checkImport(db: D1Database, files: R2Bucket, doc: Input): Promise<ImportCheck> {
  const { scope, exportedAt } = envelope(doc);
  if (scope === "all") {
    const tables = checkTables(await readSchema(db), doc.restore),
      { lost } = await withFoundMockups(files, tables.canvases);
    return { scope, exportedAt, file: count(tables), now: count(await readTables(db)), lostMockups: lost };
  }
  const { purchases } = readPurchases(doc),
    { results } = await db.prepare("SELECT id FROM purchases").all<{ id: string }>(),
    added = purchases.filter((p) => !results.some((x) => x.id === p.id));
  return {
    scope: "purchases",
    exportedAt,
    added: added.length,
    total: added.flatMap((p) => p.items).reduce((n, i) => n + i.total, 0),
    known: purchases.length - added.length,
    offStock: added.filter((p) => !p.off_stock).length,
  };
}
