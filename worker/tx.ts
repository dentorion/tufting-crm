import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";

export type Row = Record<string, string | number | null>;
export type Table = "frames" | "yarns" | "materials" | "shops" | "purchases" | "purchase_items" | "canvases" | "rugs" | "skeins" | "yarn_usage" | "moves";
// before = null: строку создали. gone: строку удалили, before хранит её целиком.
type Undo = { t: Table; id: string; before: Row | null; gone?: true };

export class AppError extends Error {
  constructor(public code: string) { super(code); }
}

/** Копит изменения и записывает их одним пакетом вместе с событием истории. */
export class Tx {
  private stmts: D1PreparedStatement[] = [];
  private undo: Undo[] = [];
  constructor(public db: D1Database, private seq: number, private userId: string) {}

  static async open(db: D1Database, userId: string) {
    const last = await db.prepare("SELECT COALESCE(MAX(seq),0) AS n FROM events").first<{ n: number }>();
    return new Tx(db, (last?.n ?? 0) + 1, userId);
  }

  async get(t: Table, id: unknown): Promise<any> {
    const row = typeof id === "string" ? await this.db.prepare(`SELECT * FROM ${t} WHERE id = ?`).bind(id).first() : null;
    if (!row) throw new AppError("not_found");
    return row;
  }

  private put(t: Table, row: Row) {
    const cols = Object.keys(row);
    this.stmts.push(this.db.prepare(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).bind(...Object.values(row)));
  }

  insert(t: Table, row: Row): string {
    const id = (row.id as string) ?? crypto.randomUUID();
    this.put(t, { ...row, id });
    this.undo.push({ t, id, before: null });
    return id;
  }

  /** Удаляет строку. rowid тоже запоминаем: по нему идёт порядок движений. */
  async remove(t: Table, id: string) {
    const before = await this.db.prepare(`SELECT rowid AS rowid, * FROM ${t} WHERE id = ?`).bind(id).first<Row>();
    if (!before) throw new AppError("not_found");
    this.stmts.push(this.db.prepare(`DELETE FROM ${t} WHERE id = ?`).bind(id));
    this.undo.push({ t, id, before, gone: true });
  }

  private set(t: Table, id: string, patch: Row) {
    this.stmts.push(this.db.prepare(`UPDATE ${t} SET ${Object.keys(patch).map((c) => `${c} = ?`).join(",")} WHERE id = ?`).bind(...Object.values(patch), id));
  }

  update(t: Table, row: Row, patch: Row) {
    const before = Object.fromEntries(Object.keys(patch).map((c) => [c, row[c]]));
    this.set(t, row.id as string, patch);
    this.undo.push({ t, id: row.id as string, before });
  }

  async commit(type: string, data: object, canUndo = true) {
    const event = this.db.prepare("INSERT INTO events (seq, at, user_id, type, data, undo) VALUES (?,?,?,?,?,?)")
      .bind(this.seq, new Date().toISOString(), this.userId, type, JSON.stringify(data), canUndo ? JSON.stringify(this.undo) : null);
    await this.db.batch([event, ...this.stmts]);
  }

  /** Отменяет последнее ещё не отменённое действие. Только последнее: иначе остатки разойдутся. */
  async revertLast(expected: number) {
    const ev = await this.db.prepare("SELECT seq, type, data, undo FROM events WHERE undone = 0 AND undo IS NOT NULL ORDER BY seq DESC LIMIT 1")
      .first<{ seq: number; type: string; data: string; undo: string }>();
    if (!ev || ev.seq !== expected) throw new AppError("undo_stale");
    for (const u of (JSON.parse(ev.undo) as Undo[]).reverse()) {
      if (u.gone) this.put(u.t, u.before!);
      else if (u.before) this.set(u.t, u.id, u.before);
      else this.stmts.push(this.db.prepare(`DELETE FROM ${u.t} WHERE id = ?`).bind(u.id));
    }
    this.stmts.push(this.db.prepare("UPDATE events SET undone = 1 WHERE seq = ?").bind(ev.seq));
    await this.commit("undo", { type: ev.type, ...JSON.parse(ev.data) }, false);
  }
}
