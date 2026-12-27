// Убирает пробные данные. Настоящие записи не трогает: если они опираются на пробные, ничего не удаляет.
import type { Bindings } from "../worker/index";
import type { Manifest } from "./fill";

const LABELS: Record<string, string> = {
  events: "действие в истории",
  users: "пользователь",
  shops: "магазин",
  purchases: "закупка",
  purchase_items: "товар закупки",
  yarns: "пряжа",
  skeins: "моток",
  yarn_usage: "расход пряжи",
  materials: "материал",
  moves: "расход материала",
  glue_cans: "банка клея",
  frames: "рама",
  canvases: "полотно",
  rugs: "ковёр",
  listings: "площадка ковра",
  sales: "продажа",
  statuses: "статус",
  minimums: "минимум в плане",
  brands: "фирма",
  models: "модель",
};
type Row = Record<string, string | number | null>;

/** Возвращает места, где настоящие и пробные записи связаны. Пустой список: всё пробное удалено. */
export async function clear({ DB, FILES }: Bindings, made: Manifest): Promise<string[]> {
  const mine: Record<string, (string | number)[]> = { ...made.rows, users: [made.userId], events: made.seqs };
  const keyOf = (table: string) => (table === "events" ? "seq" : "id"),
    listed = (column: string) => `${column} IN (SELECT value FROM json_each(?))`,
    all = async <T>(sql: string, ...params: string[]) =>
      (
        await DB.prepare(sql)
          .bind(...params)
          .all<T>()
      ).results;

  // Где выставлен пробный ковёр, могли поменять и руками. Это уходит вместе с ковром.
  const listings = await all<{ id: string }>(
    `SELECT id FROM listings WHERE ${listed("rug_id")}`,
    JSON.stringify(mine.rugs ?? []),
  );
  mine.listings = [...new Set([...(mine.listings ?? []), ...listings.map((x) => x.id)])];

  const describe = async (table: string, id: string | number) => {
    const [row] = await all<Row>(`SELECT * FROM ${table} WHERE ${keyOf(table)} = ?1`, String(id));
    const name = row?.color ? `${row.brand} ${row.model} ${row.color}` : (row?.name ?? row?.number ?? row?.type);
    return `${LABELS[table]}${name ? ` «${name}»` : ""}`;
  };

  const links: string[] = [];
  for (const table of Object.keys(LABELS))
    for (const fk of await all<{ table: string; from: string }>(`PRAGMA foreign_key_list(${table})`)) {
      // Площадки настоящие, пробных не бывает.
      if (fk.table === "platforms") continue;
      // Модель пробной пряжи могла попасть в настоящую фирму. Удалить её это не мешает.
      const own = table === "models" ? "0" : listed(keyOf(table));
      const crossed = await all<Row>(
        `SELECT ${keyOf(table)} AS id, ${fk.from} AS ref FROM ${table}
         WHERE ${fk.from} IS NOT NULL AND (${own.replace("?", "?1")}) <> (${listed(fk.from).replace("?", "?2")})`,
        JSON.stringify(mine[table] ?? []),
        JSON.stringify(mine[fk.table] ?? []),
      );
      for (const x of crossed) {
        if (table === "models" && mine.models?.includes(x.id!)) continue;
        links.push(`${await describe(table, x.id!)} → ${await describe(fk.table, x.ref!)}`);
      }
    }
  if (links.length) return [...new Set(links)];

  // Настоящее действие могло менять только пробную запись, например начать стрижку. После очистки отменять в нём нечего.
  const ids = Object.values(made.rows).flat();
  const outdated = DB.prepare(
    `UPDATE events SET undo = NULL WHERE undo IS NOT NULL AND NOT ${listed("seq")}
     AND EXISTS (SELECT 1 FROM json_each(events.undo) u WHERE ${listed("json_extract(u.value, '$.id')")})`,
  ).bind(JSON.stringify(made.seqs), JSON.stringify(ids));
  await DB.batch([
    DB.prepare("PRAGMA defer_foreign_keys = ON"),
    outdated,
    ...Object.entries(mine).map(([table, list]) =>
      DB.prepare(`DELETE FROM ${table} WHERE ${listed(keyOf(table))}`).bind(JSON.stringify(list)),
    ),
  ]);
  for (const key of made.files) await FILES.delete(key);
  return [];
}
