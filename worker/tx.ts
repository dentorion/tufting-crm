import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import type {
  Ad,
  Brand,
  CanvasRow,
  Frame,
  GlueCan,
  Listing,
  MaterialRow,
  Minimum,
  Move,
  Platform,
  ProductionPlan,
  PurchaseItem,
  PurchaseRow,
  RugNorm,
  RugRow,
  RugUsage,
  Sale,
  Shop,
  SkeinRow,
  Status,
  Yarn,
  YarnModel,
  YarnUsage,
} from "../shared/types";
import type { EventType } from "../shared/events";
import { AppError } from "./errors";

/** Таблицы, которые меняют действия. */
type Tables = {
  frames: Frame;
  yarns: Yarn;
  materials: MaterialRow;
  shops: Shop;
  purchases: PurchaseRow;
  purchase_items: PurchaseItem;
  canvases: CanvasRow;
  rugs: RugRow;
  skeins: SkeinRow;
  yarn_usage: YarnUsage;
  moves: Move;
  glue_cans: GlueCan;
  listings: Listing;
  sales: Sale;
  ads: Ad;
  minimums: Minimum;
  production_plans: ProductionPlan;
  rug_norms: RugNorm;
  rug_usage: RugUsage;
  platforms: Platform;
  statuses: Status;
  brands: Brand;
  models: YarnModel;
};
type Table = keyof Tables;
type Row = Record<string, string | number | null>;
// before = null: строку создали. gone: строку удалили, before хранит её целиком.
type Undo = { t: Table; id: string; before: Row | null; gone?: true };

/** Копит изменения и записывает их одним пакетом вместе с событием истории. */
export class Tx {
  private stmts: D1PreparedStatement[] = [];
  private undo: Undo[] = [];
  /** Файлы, которые станут не нужны. Удалять их можно только после записи: до неё на них ещё ссылаются. */
  readonly droppedFiles: string[] = [];
  constructor(
    public db: D1Database,
    readonly seq: number,
    private userId: string,
    private requestId: string | null,
  ) {}

  static async open(db: D1Database, userId: string, requestId: string | null) {
    const last = await db.prepare("SELECT COALESCE(MAX(seq),0) AS n FROM events").first<{ n: number }>();
    return new Tx(db, (last?.n ?? 0) + 1, userId, requestId);
  }

  /** Этот запрос уже записан: экран повторил его, потому что не дождался ответа. */
  async isRepeat(): Promise<boolean> {
    return !!this.requestId && this.exists("SELECT 1 FROM requests WHERE id = ?", this.requestId);
  }

  async get<T extends Table>(t: T, id: unknown): Promise<Tables[T]> {
    const row =
      typeof id === "string"
        ? await this.db.prepare(`SELECT * FROM ${t} WHERE id = ?`).bind(id).first<Tables[T]>()
        : null;
    if (!row) throw new AppError("not_found");
    return row;
  }

  /** Все строки, у которых поля равны заданным. Порядок тот, в котором их записали. */
  async all<T extends Table>(t: T, where: Partial<Tables[T]> = {}): Promise<Tables[T][]> {
    const cols = Object.keys(where),
      filter = cols.length ? `WHERE ${cols.map((c) => `${c} = ?`).join(" AND ")}` : "";
    const { results } = await this.db
      .prepare(`SELECT * FROM ${t} ${filter} ORDER BY rowid`)
      .bind(...Object.values(where))
      .all<Tables[T]>();
    return results;
  }

  /** Есть ли хоть одна строка по запросу. */
  async exists(sql: string, ...params: (string | number | null)[]): Promise<boolean> {
    return !!(await this.db
      .prepare(sql)
      .bind(...params)
      .first());
  }

  private put(t: Table, row: Row) {
    const cols = Object.keys(row);
    this.stmts.push(
      this.db
        .prepare(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
        .bind(...Object.values(row)),
    );
  }

  insert<T extends Table>(t: T, row: Partial<Tables[T]>): string {
    const id = row.id ?? crypto.randomUUID();
    this.put(t, { ...row, id } as Row);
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
    const assignments = Object.keys(patch)
      .map((c) => `${c} = ?`)
      .join(",");
    this.stmts.push(this.db.prepare(`UPDATE ${t} SET ${assignments} WHERE id = ?`).bind(...Object.values(patch), id));
  }

  update<T extends Table>(t: T, row: Tables[T], patch: Partial<Tables[T]>) {
    const before = Object.fromEntries(Object.keys(patch).map((c) => [c, (row as Row)[c]]));
    this.set(t, row.id, patch as Row);
    this.undo.push({ t, id: row.id, before });
  }

  /** Ставит или убирает фото ковра. Прежний файл удаляется, поэтому для отмены ничего не запоминаем. Отдаёт, было ли фото. */
  async setPhoto(rugId: string, file: string | null): Promise<boolean> {
    const old = await this.db
      .prepare("SELECT file FROM rug_photos WHERE rug_id = ?")
      .bind(rugId)
      .first<{ file: string }>();
    if (old) this.droppedFiles.push(old.file);
    this.stmts.push(
      file
        ? this.db
            .prepare(
              "INSERT INTO rug_photos (rug_id, file) VALUES (?,?) ON CONFLICT (rug_id) DO UPDATE SET file = excluded.file",
            )
            .bind(rugId, file)
        : this.db.prepare("DELETE FROM rug_photos WHERE rug_id = ?").bind(rugId),
    );
    return !!old;
  }

  /** Если вернуть назад нечего, отмены у действия не будет. */
  async commit(type: EventType, data: object) {
    const event = this.db
      .prepare("INSERT INTO events (seq, at, user_id, type, data, undo) VALUES (?,?,?,?,?,?)")
      .bind(
        this.seq,
        new Date().toISOString(),
        this.userId,
        type,
        JSON.stringify(data),
        this.undo.length ? JSON.stringify(this.undo) : null,
      );
    const request = this.requestId
      ? [this.db.prepare("INSERT INTO requests (id) VALUES (?)").bind(this.requestId)]
      : [];
    await this.db.batch([event, ...request, ...this.stmts]);
  }

  /** Отменяет последнее ещё не отменённое действие. Только последнее: иначе остатки разойдутся.
   *  isStored: есть ли ещё такая картинка. Прежний макет могли удалить в «Графике», тогда полотно остаётся без макета. */
  async revertLast(expected: unknown, isStored: (file: string) => Promise<boolean>) {
    const ev = await this.db
      .prepare(
        "SELECT seq, type, data, undo FROM events WHERE undone = 0 AND undo IS NOT NULL ORDER BY seq DESC LIMIT 1",
      )
      .first<{ seq: number; type: string; data: string; undo: string }>();
    if (!ev || ev.seq !== expected) throw new AppError("undo_stale");
    for (const u of (JSON.parse(ev.undo) as Undo[]).reverse()) {
      if (u.gone) this.put(u.t, u.before!);
      else if (u.before) {
        const { mockup } = u.before,
          isLost = typeof mockup === "string" && !(await isStored(mockup));
        this.set(u.t, u.id, isLost ? { ...u.before, mockup: null, mockup_mirrored: null } : u.before);
      } else {
        // Ковёр могли успеть сфотографировать.
        if (u.t === "rugs") await this.setPhoto(u.id, null);
        this.stmts.push(this.db.prepare(`DELETE FROM ${u.t} WHERE id = ?`).bind(u.id));
      }
    }
    this.stmts.push(this.db.prepare("UPDATE events SET undone = 1 WHERE seq = ?").bind(ev.seq));
    await this.commit("undo", { type: ev.type, ...JSON.parse(ev.data) });
  }
}
