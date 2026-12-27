import type { D1Database } from "@cloudflare/workers-types";
import type { BoughtItem, CanvasEnd, CanvasRow, EventData, HistoryEvent, PurchaseRow, State } from "../shared/types";
import { byName } from "../shared/names";

// Сколько последних событий отдаём экранам. Всё остальное остаётся в базе. Закупки и списания отдаём все: их фильтруют на экране.
const EVENTS_SHOWN = 100;

type EventRow = Omit<HistoryEvent, "data"> & { data: string };

/** Всё, что показывают экраны, одним снимком базы. */
export async function readState(db: D1Database): Promise<State> {
  const rows = await db.batch<unknown>(
    [
      "SELECT * FROM users",
      "SELECT * FROM yarns ORDER BY rowid",
      `SELECT id, yarn_id, full_g, weight_g, state, rug_id FROM skeins
       WHERE state <> 'used' ORDER BY weight_g = full_g, weight_g`,
      `SELECT m.*, COALESCE(SUM(v.qty),0) AS qty FROM materials m LEFT JOIN moves v ON v.material_id = m.id
       GROUP BY m.id`,
      "SELECT * FROM shops",
      "SELECT * FROM purchases ORDER BY bought_on DESC, rowid DESC",
      `SELECT c.*, COALESCE((SELECT -SUM(v.qty) FROM moves v JOIN materials m ON m.id = v.material_id
           WHERE v.canvas_id = c.id AND m.kind = 'glue'),0) AS glue_g
       FROM canvases c ORDER BY c.number DESC`,
      `SELECT r.*, sl.price AS sold_price, sl.sold_on,
         COALESCE((SELECT SUM(grams) FROM yarn_usage WHERE rug_id = r.id),0) AS yarn_g,
         COALESCE((SELECT SUM(cost) FROM yarn_usage WHERE rug_id = r.id),0)
           - COALESCE((SELECT SUM(cost) FROM moves WHERE rug_id = r.id),0) AS cost
       FROM rugs r LEFT JOIN sales sl ON sl.rug_id = r.id AND sl.returned_on IS NULL ORDER BY r.rowid`,
      `SELECT e.seq, e.at, u.name AS user, e.type, e.data, e.undone, e.undo IS NOT NULL AS can_undo
       FROM events e JOIN users u ON u.id = e.user_id ORDER BY e.seq DESC LIMIT ${EVENTS_SHOWN}`,
      "SELECT * FROM frames",
      `SELECT i.*, (SELECT full_g FROM skeins WHERE item_id = i.id LIMIT 1) AS skein_g
       FROM purchase_items i ORDER BY i.rowid`,
      // Закупки с нулевой ценой (то, что уже лежало на складе) среднюю не занижают.
      `SELECT ROUND(SUM(s.cost) * 100.0 / SUM(s.full_g)) AS price
       FROM skeins s JOIN purchase_items p ON p.id = s.item_id WHERE p.total > 0`,
      "SELECT * FROM sales ORDER BY COALESCE(returned_on, sold_on) DESC, rowid DESC",
      "SELECT * FROM listings ORDER BY rowid",
      "SELECT * FROM minimums ORDER BY rowid",
      "SELECT * FROM platforms ORDER BY rowid",
      "SELECT * FROM statuses ORDER BY sort, rowid",
      "SELECT * FROM brands",
      "SELECT * FROM models",
      "SELECT * FROM glue_cans WHERE left_g > 0 ORDER BY tare_g IS NULL, rowid",
      // Журнал списаний: мотки одного цвета, списанные одним действием, идут одной строкой.
      `SELECT w.*, e.at, u.name AS user, e.type, json_extract(e.data, '$.date') AS date,
         json_extract(e.data, '$.reason') AS reason, COALESCE(json_extract(e.data, '$.comment'), '') AS comment
       FROM (
         SELECT id, seq, material_id, NULL AS yarn_id, -qty AS qty, canvas_id, rug_id FROM moves WHERE qty < 0
         UNION ALL
         SELECT MIN(y.id), y.seq, NULL, s.yarn_id, SUM(y.grams), NULL, y.rug_id
         FROM yarn_usage y JOIN skeins s ON s.id = y.skein_id GROUP BY y.seq, s.yarn_id, y.rug_id
       ) w JOIN events e ON e.seq = w.seq JOIN users u ON u.id = e.user_id
       ORDER BY w.seq DESC`,
      // Когда и чем закончилась работа на полотнах. Номер полотна не повторяется.
      `SELECT json_extract(e.data, '$.number') AS number, e.type, e.at, u.name AS user
       FROM events e JOIN users u ON u.id = e.user_id
       WHERE e.type IN ('canvas.unframe','canvas.tear','frame.remove') AND e.undone = 0`,
    ].map((sql) => db.prepare(sql)),
  );
  // Порядок тот же, что у запросов выше.
  const [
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
    [yarnPrice],
    sales,
    listings,
    minimums,
    platforms,
    statuses,
    brands,
    models,
    glue_cans,
    writeoffs,
    ends,
  ] = rows.map((r) => r.results) as [
    State["users"],
    State["yarns"],
    State["skeins"],
    State["materials"],
    State["shops"],
    PurchaseRow[],
    (CanvasRow & { glue_g: number })[],
    State["rugs"],
    EventRow[],
    State["frames"],
    BoughtItem[],
    [{ price: number | null }],
    State["sales"],
    State["listings"],
    State["minimums"],
    State["platforms"],
    State["statuses"],
    State["brands"],
    State["models"],
    State["glue_cans"],
    State["writeoffs"],
    (CanvasEnd & { number: number | null })[],
  ];
  const endOf = new Map(ends.map(({ number, ...end }) => [number, end]));
  return {
    yarn_price_100g: yarnPrice.price,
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
    rugs,
    listings,
    sales,
    minimums,
    platforms,
    statuses,
    brands: brands.sort(byName),
    models: models.sort(byName),
    writeoffs,
    events: events.map((e) => ({ ...e, data: JSON.parse(e.data) as EventData })),
  };
}
