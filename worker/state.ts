import type { D1Database } from "@cloudflare/workers-types";
import type {
  CanvasEnd,
  CanvasRow,
  EventData,
  EventsPage,
  HistoryEvent,
  PurchaseItem,
  PurchaseRow,
  State,
} from "../shared/types";
import { byName } from "../shared/names";

// Сколько последних событий отдаём экранам. Всё остальное остаётся в базе. Закупки и списания отдаём все: их фильтруют на экране.
const EVENTS_SHOWN = 100;
const selectEvents = (where = "") =>
  `SELECT e.seq, e.at, u.name AS user, e.type, e.data, e.undone, e.undo IS NOT NULL AS can_undo
   FROM events e JOIN users u ON u.id = e.user_id ${where} ORDER BY e.seq DESC LIMIT ${EVENTS_SHOWN}`;

type EventRow = Omit<HistoryEvent, "data"> & { data: string };
const toEvent = (e: EventRow): HistoryEvent => ({ ...e, data: JSON.parse(e.data) as EventData });

/** События человека user за время от from до to старше before, новые сверху. Чего нет, то не ограничивает. */
export async function readEvents(
  db: D1Database,
  { from, to, user, before }: { from?: string; to?: string; user?: string; before?: number },
): Promise<EventsPage> {
  const found = "(?1 IS NULL OR at >= ?1) AND (?2 IS NULL OR at < ?2) AND (?3 IS NULL OR user_id = ?3)",
    values = [from ?? null, to ?? null, user || null];
  const [events, [{ total }]] = await Promise.all([
    db
      .prepare(selectEvents(`WHERE ${found} AND (?4 IS NULL OR e.seq < ?4)`))
      .bind(...values, before ?? null)
      .all<EventRow>(),
    db
      .prepare(`SELECT COUNT(*) AS total FROM events WHERE ${found}`)
      .bind(...values)
      .all<{ total: number }>(),
  ]).then((answers) => [answers[0].results, answers[1].results] as const);
  return { events: events.map(toEvent), total };
}

/** Запрос и тип его строк. Самого поля row в работе нет, оно только помнит тип. */
type Query<Row> = { sql: string; row?: Row };
const query = <Row>(sql: string): Query<Row> => ({ sql });
type Rows<Q> = { [K in keyof Q]: Q[K] extends Query<infer Row> ? Row[] : never };

/** Выполняет запросы одним снимком базы. Ответы под теми же именами. */
async function readAll<Q extends Record<string, Query<unknown>>>(db: D1Database, queries: Q): Promise<Rows<Q>> {
  const names = Object.keys(queries),
    answers = await db.batch<unknown>(names.map((name) => db.prepare(queries[name].sql)));
  return Object.fromEntries(names.map((name, i) => [name, answers[i].results])) as Rows<Q>;
}

type Item<K extends keyof State> = State[K] extends (infer T)[] ? T : never;
const STATE = {
  users: query<Item<"users">>("SELECT * FROM users"),
  yarns: query<Item<"yarns">>("SELECT * FROM yarns ORDER BY rowid"),
  skeins: query<
    Item<"skeins">
  >(`SELECT id, yarn_id, full_g, weight_g, state, rug_id, CAST(ROUND(1.0 * cost * weight_g / full_g) AS INTEGER) AS value FROM skeins
       WHERE state <> 'used' ORDER BY weight_g = full_g, weight_g`),
  materials: query<
    Item<"materials">
  >(`SELECT m.*, COALESCE(SUM(v.qty),0) AS qty, COALESCE(SUM(v.cost),0) AS value FROM materials m LEFT JOIN moves v ON v.material_id = m.id
       GROUP BY m.id`),
  shops: query<Item<"shops">>("SELECT * FROM shops"),
  purchases: query<PurchaseRow>("SELECT * FROM purchases ORDER BY bought_on DESC, rowid DESC"),
  canvases: query<
    CanvasRow & { glue_g: number }
  >(`SELECT c.*, COALESCE((SELECT -SUM(v.qty) FROM moves v JOIN materials m ON m.id = v.material_id
           WHERE v.canvas_id = c.id AND m.kind = 'glue'),0) AS glue_g
       FROM canvases c ORDER BY c.number DESC`),
  rugs: query<
    Omit<Item<"rugs">, "finished_at" | "listed_at">
  >(`SELECT r.*, sl.price AS sold_price, sl.sold_on, ph.file AS photo,
         COALESCE((SELECT SUM(grams) FROM yarn_usage WHERE rug_id = r.id),0) AS yarn_g,
         COALESCE((SELECT SUM(cost) FROM yarn_usage WHERE rug_id = r.id),0)
           - COALESCE((SELECT SUM(cost) FROM moves WHERE rug_id = r.id),0) AS cost
       FROM rugs r LEFT JOIN sales sl ON sl.rug_id = r.id AND sl.returned_on IS NULL
         LEFT JOIN rug_photos ph ON ph.rug_id = r.id ORDER BY r.rowid`),
  events: query<EventRow>(selectEvents()),
  frames: query<Item<"frames">>("SELECT * FROM frames"),
  items: query<PurchaseItem>("SELECT * FROM purchase_items ORDER BY rowid"),
  sales: query<Item<"sales">>("SELECT * FROM sales ORDER BY COALESCE(returned_on, sold_on) DESC, rowid DESC"),
  listings: query<Item<"listings">>("SELECT * FROM listings ORDER BY rowid"),
  ads: query<Item<"ads">>("SELECT * FROM ads ORDER BY date DESC, rowid DESC"),
  minimums: query<Item<"minimums">>("SELECT * FROM minimums ORDER BY rowid"),
  production_plans: query<Item<"production_plans">>("SELECT * FROM production_plans ORDER BY rowid"),
  rug_norms: query<Item<"rug_norms">>("SELECT * FROM rug_norms"),
  rug_usage: query<Item<"rug_usage">>("SELECT * FROM rug_usage ORDER BY rowid"),
  platforms: query<Item<"platforms">>("SELECT * FROM platforms ORDER BY rowid"),
  statuses: query<Item<"statuses">>("SELECT * FROM statuses ORDER BY sort, rowid"),
  brands: query<Item<"brands">>("SELECT * FROM brands"),
  models: query<Item<"models">>("SELECT * FROM models"),
  glue_cans: query<Item<"glue_cans">>("SELECT * FROM glue_cans WHERE left_g > 0 ORDER BY tare_g IS NULL, rowid"),
  // Журнал списаний: мотки одного цвета, списанные одним действием, идут одной строкой.
  writeoffs: query<Item<"writeoffs">>(`SELECT w.*, e.at, u.name AS user, e.type, json_extract(e.data, '$.date') AS date,
         json_extract(e.data, '$.reason') AS reason, COALESCE(json_extract(e.data, '$.comment'), '') AS comment
       FROM (
         SELECT id, seq, material_id, NULL AS yarn_id, -qty AS qty, -cost AS cost, canvas_id, rug_id FROM moves WHERE qty < 0
         UNION ALL
         SELECT MIN(y.id), y.seq, NULL, s.yarn_id, SUM(y.grams), SUM(y.cost), NULL, y.rug_id
         FROM yarn_usage y JOIN skeins s ON s.id = y.skein_id GROUP BY y.seq, s.yarn_id, y.rug_id
       ) w JOIN events e ON e.seq = w.seq JOIN users u ON u.id = e.user_id
       ORDER BY w.seq DESC`),
  // Ковёр могли вернуть и забрать снова: действует последнее неотменённое списание.
  home_uses: query<Item<"home_uses">>(`SELECT r.id AS rug_id, MAX(e.seq) AS seq, u.name AS user
       FROM rugs r JOIN events e ON e.type = 'rug.home' AND e.undone = 0 AND json_extract(e.data, '$.rug_id') = r.id
         JOIN users u ON u.id = e.user_id
       WHERE r.home_on IS NOT NULL GROUP BY r.id`),
  // Когда и чем закончилась работа на полотнах. Номер полотна не повторяется.
  ends: query<
    CanvasEnd & { number: number | null }
  >(`SELECT json_extract(e.data, '$.number') AS number, e.type, e.at, u.name AS user
       FROM events e JOIN users u ON u.id = e.user_id
       WHERE e.type IN ('canvas.unframe','canvas.tear','frame.remove') AND e.undone = 0`),
  // Найденное сверх учёта, мотки и остальное без инструментов: сколько стоило и когда внесли.
  found: query<Item<"found">>(`SELECT e.at, CAST(ROUND(1.0 * k.cost * (k.weight_g
           + COALESCE((SELECT SUM(grams) FROM yarn_usage WHERE skein_id = k.id),0)) / k.full_g) AS INTEGER) AS cost
       FROM events e, json_each(e.undo) x JOIN skeins k ON k.id = json_extract(x.value, '$.id')
       WHERE e.type IN ('yarn.add_open','stock.recount') AND e.undone = 0
         AND json_extract(x.value, '$.t') = 'skeins' AND json_extract(x.value, '$.before') IS NULL
       UNION ALL
       SELECT e.at, v.cost FROM events e JOIN moves v ON v.seq = e.seq JOIN materials m ON m.id = v.material_id
       WHERE e.type = 'stock.recount' AND e.undone = 0 AND v.qty > 0 AND m.kind <> 'tool'`),
  // Когда ковры стали готовыми и когда их выставили. Самого номера ковра в событии нет, он в записи для отмены.
  steps: query<{ rug_id: string; type: "rug.finish" | "rug.list"; at: string }>(`
       SELECT json_extract(x.value, '$.id') AS rug_id, e.type, MAX(e.at) AS at FROM events e, json_each(e.undo) x
       WHERE e.type IN ('rug.finish','rug.list') AND e.undone = 0 AND json_extract(x.value, '$.t') = 'rugs' GROUP BY 1, 2`),
  counts: query<{ total: number }>("SELECT COUNT(*) AS total FROM events"),
};

/** Всё, что показывают экраны. */
export async function readState(db: D1Database): Promise<State> {
  const {
    users,
    yarns,
    skeins,
    materials,
    shops,
    purchases,
    canvases,
    rugs,
    events,
    frames,
    items,
    sales,
    listings,
    ads,
    minimums,
    production_plans,
    rug_norms,
    rug_usage,
    platforms,
    statuses,
    brands,
    models,
    glue_cans,
    writeoffs,
    home_uses,
    ends,
    found,
    steps,
    counts,
  } = await readAll(db, STATE);
  const endOf = new Map(ends.map(({ number, ...end }) => [number, end])),
    stepAt = new Map(steps.map((x) => [`${x.type} ${x.rug_id}`, x.at]));
  return {
    // По алфавиту сортируем здесь: SQLite ставит строчную кириллицу после всех заглавных.
    users: users.sort(byName),
    frames: frames.sort(byName),
    yarns,
    skeins,
    materials: materials.sort(byName),
    glue_cans,
    shops: shops.sort(byName),
    purchases: purchases.map((p) => ({ ...p, items: items.filter((i) => i.purchase_id === p.id) })),
    canvases: canvases.map((c) => ({ ...c, ended: endOf.get(c.number) ?? null })),
    rugs: rugs.map((r) => ({
      ...r,
      finished_at: stepAt.get(`rug.finish ${r.id}`) ?? null,
      listed_at: (r.listed && stepAt.get(`rug.list ${r.id}`)) || null,
    })),
    listings,
    sales,
    ads,
    minimums,
    production_plans,
    rug_norms,
    rug_usage,
    platforms,
    statuses,
    brands: brands.sort(byName),
    models: models.sort(byName),
    writeoffs,
    found,
    home_uses,
    events: events.map(toEvent),
    events_total: counts[0].total,
  };
}
