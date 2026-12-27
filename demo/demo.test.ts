import { beforeAll, expect, test } from "vitest";
import { act, buy, env, get, stretched, YARN } from "../worker/testing";
import { clear } from "./clear";
import { fill, type Manifest } from "./fill";

const TABLES =
  "users platforms statuses brands models yarns materials shops purchases purchase_items frames canvases rugs listings sales skeins yarn_usage moves glue_cans minimums events";
const all = async (sql: string): Promise<any[]> => (await env.DB.prepare(sql).all()).results;
/** Все строки базы до знака вместе с их порядком. */
const dump = async () =>
  Object.fromEntries(
    await Promise.all(
      TABLES.split(" ").map(async (t) => [t, await all(`SELECT rowid AS row, * FROM ${t} ORDER BY rowid`)]),
    ),
  );

/** Заполнение это сотни действий подряд. */
const timeout = 120_000;
let made: Manifest;
const refill = () => fill(env, (created) => (made = created));
const undoLast = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });

beforeAll(async () => {
  const canvas_id = await stretched();
  await act("rug.add", { canvas_id, name: "Настоящий", width_cm: 1, length_cm: 1 });
  await buy({ ...YARN, qty: 2, total: 100 });
});

test(
  "заполнение не трогает настоящие записи, учёт сходится, очистка не рвёт связи и возвращает всё как было",
  { timeout },
  async () => {
    const before = await dump(),
      lastSeq = (await get()).events[0].seq;
    await refill();
    const filled = await dump();
    for (const [table, rows] of Object.entries<any[]>(before))
      expect(filled[table]).toEqual(expect.arrayContaining(rows));

    // Ни минуса на складе, ни лишнего веса, ни потерянных денег.
    for (const broken of [
      "SELECT material_id FROM moves GROUP BY material_id HAVING SUM(qty) < 0 OR SUM(cost) < 0",
      `SELECT s.id FROM skeins s LEFT JOIN yarn_usage u ON u.skein_id = s.id GROUP BY s.id
     HAVING s.full_g <> s.weight_g + COALESCE(SUM(u.grams), 0)`,
      `SELECT m.id FROM materials m WHERE m.kind = 'glue' AND (SELECT SUM(qty) FROM moves WHERE material_id = m.id)
     <> (SELECT SUM(left_g) FROM glue_cans WHERE material_id = m.id)`,
      `SELECT i.id FROM purchase_items i JOIN skeins s ON s.item_id = i.id GROUP BY i.id HAVING SUM(s.cost) <> i.total`,
      "SELECT id FROM skeins WHERE (state = 'used') <> (weight_g = 0)",
    ])
      expect(await all(broken)).toEqual([]);

    // Все этапы на месте, даты не из будущего, последнее действие в истории настоящее.
    const s = await get();
    expect(new Set(s.rugs.map((r: any) => (r.listed ? "listed" : r.stage)))).toEqual(
      new Set(["tufting", "tufted", "wait_shear", "shearing", "ready", "listed", "sold", "scrapped"]),
    );
    expect(s.events[0].seq).toBe(lastSeq);
    const [{ late }] = await all(
      "SELECT COUNT(*) AS late FROM events WHERE at > (SELECT MIN(at) FROM events WHERE seq > 0) AND seq < 0",
    );
    expect(late).toBe(0);

    await expect(refill()).rejects.toThrow("Уже есть в базе");

    // Настоящий ковёр взял пробную пряжу: очистка называет связь и ничего не удаляет.
    const rug = s.rugs.find((r: any) => r.name === "Настоящий"),
      skein = s.skeins.find((k: any) => k.state === "shelf" && made.rows.skeins.includes(k.id));
    await act("skein.take", { rug_id: rug.id, skein_ids: [skein.id] });
    const linked = await dump();
    expect(await clear(env, made)).toEqual(["моток → ковёр «Настоящий»"]);
    expect(await dump()).toEqual(linked);

    await undoLast();
    // Действие только с пробной записью очистке не мешает, но отменить его потом уже нельзя.
    const waiting = s.rugs.find((r: any) => r.stage === "wait_shear");
    await act("rug.shear", { rug_id: waiting.id });
    expect(await clear(env, made)).toEqual([]);
    const { events, ...after } = await dump(),
      { events: oldEvents, ...was } = before;
    expect(after).toEqual(was);
    expect(events.filter((e: any) => e.seq <= lastSeq)).toEqual(oldEvents);
    expect((await get()).events[0]).toMatchObject({ type: "rug.shear", can_undo: 0 });
    expect(await env.FILES.get(made.files[0])).toBeNull();
  },
);
