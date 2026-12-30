import type { D1Database } from "@cloudflare/workers-types";
import { TABLE_NAMES, type TableName, type TableRow, type TableRows } from "../shared/exchange";
import type { ExportSource, HistoryEvent } from "../shared/types";
import { readState } from "./state";

/** Таблицы целиком. rowid нужен для порядка записей и для отмены. У истории это сам seq, у людей он не важен. */
export async function readTables(db: D1Database, names: readonly TableName[] = TABLE_NAMES): Promise<TableRows> {
  const rows = await db.batch<TableRow>(
    names.map((t) =>
      db.prepare(`SELECT ${t === "events" || t === "users" ? "" : "rowid AS rowid, "}* FROM ${t} ORDER BY rowid`),
    ),
  );
  return Object.fromEntries(names.map((t, i) => [t, rows[i].results])) as TableRows;
}

/** Состояние для экранов и то, чего в нём нет: сами таблицы и вся история. Только чтение. */
export async function readExport(db: D1Database): Promise<ExportSource> {
  const [state, tables, [events, changes]] = await Promise.all([
    readState(db),
    readTables(db),
    db.batch<unknown>([
      db.prepare(`SELECT e.seq, e.at, u.name AS user, e.type, e.data, e.undone, 0 AS can_undo
       FROM events e JOIN users u ON u.id = e.user_id ORDER BY e.seq DESC`),
      // Кто внёс закупку и когда ковёр переходил на другой этап, видно из записей для отмены. Новые сверху.
      db.prepare(`SELECT json_extract(x.value, '$.t') AS source, json_extract(x.value, '$.id') AS id, e.at, u.name AS user,
         json_extract(x.value, '$.before') AS before
       FROM events e JOIN users u ON u.id = e.user_id, json_each(e.undo) x
       WHERE e.undone = 0 AND e.undo IS NOT NULL AND json_extract(x.value, '$.t') IN ('rugs','purchases')
       ORDER BY e.seq DESC, x.key DESC`),
    ]),
  ]);
  return {
    state,
    tables,
    events: (events.results as (Omit<HistoryEvent, "data"> & { data: string })[]).map((e) => ({
      ...e,
      data: JSON.parse(e.data),
    })),
    changes: (changes.results as (Omit<ExportSource["changes"][number], "before"> & { before: string | null })[]).map(
      (c) => ({ ...c, before: c.before && JSON.parse(c.before) }),
    ),
  };
}
