// Файл «Всё»: база заменяется целиком. Сначала проверяем файл, потом пишем одним пакетом: целиком или никак.
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { RUG_STEPS } from "../../shared/domain";
import {
  ADDED_STATUS,
  ADDED_TABLES,
  type Counts,
  type LostImages,
  type TableName,
  type TableRow,
  type TableRows,
  TABLE_NAMES,
  TABLES,
} from "../../shared/exchange";
import { sameName } from "../../shared/names";
import { AppError, must } from "../errors";
import { readTables } from "../export";
import type { Input } from "../input";
import { broken, envelope, isRecord, isWebLink } from "./file";

type Column = { name: string; type: string; notnull: number; pk: number };
type Link = { from: string; table: string; to: string };
type Schema = Record<TableName, { columns: Column[]; links: Link[] }>;

/** Поля и связи таблиц спрашиваем у самой базы, чтобы проверка не отставала от schema.sql. */
export async function readSchema(db: D1Database): Promise<Schema> {
  const rows = await db.batch<unknown>(
    TABLE_NAMES.flatMap((t) => [
      db.prepare(`SELECT name, type, "notnull", pk FROM pragma_table_info('${t}')`),
      db.prepare(`SELECT "from", "table", "to" FROM pragma_foreign_key_list('${t}')`),
    ]),
  );
  return Object.fromEntries(
    TABLE_NAMES.map((t, i) => [t, { columns: rows[2 * i].results, links: rows[2 * i + 1].results }]),
  ) as Schema;
}

/** Номер строки в таблице. По нему идёт порядок записей, и его помнит отмена. */
const ROWID: Column = { name: "rowid", type: "INTEGER", notnull: 1, pk: 0 };
const isValue = (c: Column, v: unknown) =>
  v === null ? !c.notnull && !c.pk : c.type === "INTEGER" ? Number.isSafeInteger(v) : typeof v === "string";

function parsed(json: unknown): unknown {
  try {
    return typeof json === "string" ? JSON.parse(json) : undefined;
  } catch {
    return undefined;
  }
}

/** Имена таблиц и полей из записи для отмены попадают в SQL, поэтому пропускаем только известные. */
function isUndo(schema: Schema, json: string): boolean {
  const list = parsed(json);
  return (
    Array.isArray(list) &&
    list.every((u) => {
      if (!isRecord(u) || typeof u.id !== "string" || typeof u.t !== "string" || !Object.hasOwn(TABLES, u.t))
        return false;
      if (u.before === null) return true;
      const known = [ROWID, ...schema[u.t as TableName].columns];
      return (
        isRecord(u.before) &&
        Object.entries(u.before).every(([name, v]) => known.some((c) => c.name === name && isValue(c, v)))
      );
    })
  );
}

/** Проверяет каждую строку: поля, типы, повторы и ссылки. Место ошибки называем человеку. */
export function checkTables(schema: Schema, input: unknown): TableRows {
  must(isRecord(input), "import_old");
  const tables = {} as TableRows,
    keys = {} as Record<TableName, Set<unknown>>;
  const at = (t: TableName, i: number, field = "") => `«${TABLES[t]}», запись ${i + 1}${field && `, поле ${field}`}`;
  for (const t of TABLE_NAMES) {
    const rows = input[t] ?? (ADDED_TABLES.includes(t) ? [] : undefined),
      { columns } = schema[t],
      key = columns.find((c) => c.pk)!.name;
    if (!Array.isArray(rows)) return broken(`«${TABLES[t]}»`);
    const fields = Object.keys(rows[0] ?? {}),
      known = [ROWID, ...columns];
    rows.forEach((row: unknown, i) => {
      if (!isRecord(row) || Object.keys(row).length !== fields.length) return broken(at(t, i));
      for (const f of fields) {
        const column = known.find((c) => c.name === f);
        if (!column || !isValue(column, row[f])) broken(at(t, i, f));
      }
    });
    for (const unique of [key, ...(fields.includes("rowid") ? ["rowid"] : [])]) {
      const seen = new Set(rows.map((r) => r[unique]));
      if (seen.size !== rows.length || seen.has(undefined)) broken(`«${TABLES[t]}», поле ${unique}`);
      if (unique === key) keys[t] = seen;
    }
    tables[t] = rows as TableRow[];
  }
  for (const t of TABLE_NAMES)
    for (const { from, table } of schema[t].links)
      tables[t].forEach((row, i) => {
        if (row[from] != null && !keys[table as TableName].has(row[from])) broken(at(t, i, from));
      });

  // Без товара строку закупки не показать ни на одном экране.
  tables.purchase_items.forEach((x, i) => {
    if ((x.yarn_id == null) === (x.material_id == null)) broken(at("purchase_items", i));
  });
  tables.events.forEach((e, i) => {
    if (!isRecord(parsed(e.data)) || !Date.parse(String(e.at))) broken(at("events", i));
    if (e.undo != null && !isUndo(schema, String(e.undo))) broken(at("events", i, "undo"));
  });
  tables.shops.forEach((s, i) => {
    if (s.url && !isWebLink(String(s.url))) broken(at("shops", i, "url"));
  });
  if (!keys.statuses.has(ADDED_STATUS.id)) {
    const last = tables.statuses.reduce((n, x) => Math.max(n, Number(x.rowid)), 0),
      isNumbered = tables.statuses.some((x) => x.rowid !== undefined);
    tables.statuses.push({ ...(isNumbered && { rowid: last + 1 }), ...ADDED_STATUS });
    keys.statuses.add(ADDED_STATUS.id);
  }
  // На основных этапах держится учёт: без любого из них экраны не откроются.
  for (const step of RUG_STEPS) if (!keys.statuses.has(step)) broken(`«${TABLES.statuses}», ${step}`);
  return tables;
}

export const count = (tables: TableRows): Counts => ({
  purchases: tables.purchases.length,
  total: tables.purchase_items.reduce((n, i) => n + Number(i.total), 0),
  shops: tables.shops.filter((s) => !s.removed).length,
  yarns: tables.yarns.filter((y) => !y.removed).length,
  skeins: tables.skeins.filter((k) => k.state !== "used").length,
  frames: tables.frames.filter((f) => !f.removed).length,
  rugs: tables.rugs.length,
  sales: tables.sales.length,
  events: tables.events.length,
});

/** Картинок в файле нет. Если её нет и в хранилище, полотно останется без макета, а ковёр без фото. */
export async function withFoundImages(files: R2Bucket, { canvases, rug_photos }: TableRows) {
  const isFound = async (file: TableRow[string]) => file == null || !!(await files.head(String(file)));
  const mockups = await Promise.all(canvases.map((c) => isFound(c.mockup))),
    photos = await Promise.all(rug_photos.map((p) => isFound(p.file)));
  const lost: LostImages = {
    mockups: mockups.filter((found) => !found).length,
    photos: photos.filter((found) => !found).length,
  };
  return {
    canvases: canvases.map((c, i) => (mockups[i] ? c : { ...c, mockup: null })),
    rug_photos: rug_photos.filter((_, i) => photos[i]),
    lost,
  };
}

/** Никого из людей не удаляем: на телефонах уже выбрано, кто работает. Тот же человек узнаётся по номеру, имени или иконке: имя могли сменить после выгрузки. */
function mergeUsers(now: TableRow[], fromFile: TableRow[]) {
  const ids = new Map<unknown, string | number | null>(),
    users = now.map((u) => ({ ...u }));
  for (const u of fromFile) {
    const known =
      users.find((x) => x.id === u.id) ??
      users.find((x) => sameName(String(x.name), String(u.name))) ??
      users.find((x) => u.icon && x.icon === u.icon);
    ids.set(u.id, (known ?? u).id);
    if (known) {
      known.timezone ??= u.timezone;
      known.icon ??= u.icon;
    } else users.push({ ...u });
  }
  return { users, ids };
}

/** Строки одним запросом на часть таблицы. Самый длинный текст в запросе D1: 2 МБ. */
const MAX_CHUNK = 400_000;
function inserts(db: D1Database, table: TableName, rows: TableRow[]) {
  if (!rows.length) return [];
  const chunks: string[][] = [[]];
  let size = 0;
  for (const row of rows) {
    const json = JSON.stringify(row);
    if (size && size + json.length > MAX_CHUNK) {
      chunks.push([]);
      size = 0;
    }
    chunks.at(-1)!.push(json);
    size += json.length;
  }
  // Имена полей уже сверены со схемой.
  const fields = Object.keys(rows[0]),
    sql = `INSERT INTO ${table} (${fields.join(",")})
      SELECT ${fields.map((f) => `json_extract(value, '$.${f}')`).join(",")} FROM json_each(?) ORDER BY key`;
  return chunks.map((c) => db.prepare(sql).bind(`[${c.join(",")}]`));
}

/** Заменяет все данные данными файла. userId: кто загрузил, он попадёт в историю. */
export async function restore(db: D1Database, files: R2Bucket, doc: Input, userId: string) {
  const { scope, exportedAt } = envelope(doc);
  must(scope === "all", "bad_input");
  const tables = checkTables(await readSchema(db), doc.restore),
    now = await readTables(db, ["users"]),
    { users, ids } = mergeUsers(now.users, tables.users),
    { canvases, rug_photos } = await withFoundImages(files, tables);
  const data = {
    ...tables,
    users,
    canvases,
    rug_photos,
    events: tables.events.map((e): TableRow => ({ ...e, user_id: ids.get(e.user_id)! })),
  };
  const seq = data.events.reduce((n, e) => Math.max(n, Number(e.seq)), 0) + 1;
  try {
    await db.batch([
      ...[...TABLE_NAMES].reverse().map((t) => db.prepare(`DELETE FROM ${t}`)),
      ...TABLE_NAMES.flatMap((t) => inserts(db, t, data[t])),
      db
        .prepare("INSERT INTO events (seq, at, user_id, type, data) VALUES (?,?,?,'import.all',?)")
        .bind(seq, new Date().toISOString(), userId, JSON.stringify({ date: exportedAt })),
    ]);
  } catch (e) {
    // Условия схемы (этапы, виды, единственная продажа) проверяет сама база. Пакет при этом отменяется целиком.
    if (e instanceof Error && /constraint failed/i.test(e.message))
      throw new AppError("import_broken", /constraint failed: ([^:]*)/i.exec(e.message)?.[1].trim());
    throw e;
  }
}
