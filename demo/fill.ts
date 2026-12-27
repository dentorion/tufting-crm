// Наполняет базу пробной мастерской. Всё проходит через те же действия сервера, что и записи с экрана.
import { mock } from "node:test";
import { GROSZ_PER_ZLOTY, UNIT } from "../shared/domain";
import type { GlueCan, SkeinRow } from "../shared/types";
import { sameName } from "../shared/names";
import { sameYarn, yarnName } from "../shared/yarn";
import { actions } from "../worker/actions";
import type { Bindings } from "../worker/index";
import { saveMockup } from "../worker/mockup";
import { Tx } from "../worker/tx";
import * as data from "./data";
import type { MaterialKey, RugData, YarnKey } from "./data";
import { drawMockup } from "./mockup";

export const DEMO_USER = "Демо";
/** Что создало заполнение. По этому списку очистка убирает только своё. */
export type Manifest = { userId: string; seqs: number[]; rows: Record<string, string[]>; files: string[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const STEP_MS = 6 * 60 * 1000;
/** Пробные события получают номера меньше настоящих: в истории они раньше, и отмена последнего действия их не касается. */
const SEQ_ROOM = 10_000;
/** Сколько уходит на см² ковра. */
const YARN_G_PER_CM2 = 0.22;
const GLUE_G_PER_CM2 = 0.11;
const EMPTY_CAN_G = 280;

/** Имена, которые заполнение займёт. Совпадение с настоящей записью могло бы её изменить. */
async function takenNames({ DB }: Bindings): Promise<string[]> {
  const list = async <T>(sql: string) => (await DB.prepare(sql).all<T>()).results;
  const yarns = await list<(typeof data.YARNS)["black"]>("SELECT * FROM yarns"),
    names = await list<{ name: string }>(
      "SELECT name FROM users UNION ALL SELECT name FROM frames WHERE removed = 0 UNION ALL SELECT name FROM statuses",
    );
  const mine = [DEMO_USER, ...Object.values(data.FRAMES).map((f) => f.name), ...data.STATUSES.map((x) => x.name)];
  return [
    ...mine.filter((name) => names.some((x) => sameName(x.name, name))),
    ...Object.values(data.YARNS)
      .filter((y) => yarns.some((x) => sameYarn(x, y)))
      .map(yarnName),
  ];
}

/** onCreated получает список созданного и тогда, когда заполнение оборвалось. */
export async function fill(env: Bindings, onCreated: (created: Manifest) => void) {
  const taken = await takenNames(env);
  if (taken.length) throw new Error(`Уже есть в базе: ${taken.join(", ")}`);
  const first = await env.DB.prepare("SELECT MIN(at) AS at, MIN(seq) AS seq FROM events").first<{
    at: string | null;
    seq: number | null;
  }>();
  const userId = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO users (id, name) VALUES (?, ?)").bind(userId, DEMO_USER).run();
  const demo = new Demo(env, userId, first?.at ? Date.parse(first.at) : Date.now(), (first?.seq ?? 1) - SEQ_ROOM);
  mock.timers.enable({ apis: ["Date"] });
  try {
    await demo.run();
  } finally {
    mock.timers.reset();
    onCreated(await demo.created());
  }
}

type Task = [day: number, work: () => Promise<unknown>];

class Demo {
  private now = 0;
  private files: string[] = [];
  private ids = new Map<string, string>();
  constructor(
    private env: Bindings,
    private userId: string,
    private end: number,
    private seq: number,
  ) {}

  private all = async <T>(sql: string, ...params: (string | number)[]) =>
    (
      await this.env.DB.prepare(sql)
        .bind(...params)
        .all<T>()
    ).results;

  /** Сегодня по пробным часам. */
  private get date() {
    return new Date(this.now).toISOString().slice(0, 10);
  }

  private async commit(type: string, work: (tx: Tx) => Promise<object>) {
    this.now += STEP_MS;
    mock.timers.setTime(this.now);
    const tx = new Tx(this.env.DB, this.seq++, this.userId, null);
    await tx.commit(type, await work(tx));
  }
  private act = (type: string, p: object) => this.commit(type, (tx) => actions[type](tx, { ...p }));

  /** Записывает строку и запоминает её id под своим ключом. */
  private async add(key: string, table: string, type: string, p: object) {
    await this.act(type, p);
    const [row] = await this.all<{ id: string }>(`SELECT id FROM ${table} ORDER BY rowid DESC LIMIT 1`);
    this.ids.set(key, row.id);
  }
  private id = (key: string) => this.ids.get(key)!;

  async run() {
    const tasks = [
      ...this.settings(),
      ...this.purchases(),
      ...this.canvases(),
      ...this.writeOffs(),
      ...this.plan(),
    ].sort(([a], [b]) => b - a);
    for (const [day, work] of tasks) {
      this.now = Math.max(this.now, this.end - day * DAY_MS);
      await work();
    }
  }

  private settings(): Task[] {
    return [
      ...Object.entries(data.SHOPS).map(([key, shop]): Task => [105, () => this.add(key, "shops", "shop.add", shop)]),
      ...Object.entries(data.FRAMES).map(([key, f]): Task => [99, () => this.add(key, "frames", "frame.add", f)]),
      ...data.STATUSES.map(({ day, ...s }): Task => [day, () => this.add(s.name, "statuses", "status.add", s)]),
    ];
  }

  private purchases(): Task[] {
    return data.PURCHASES.map(({ day, shop, items }): Task => [
      day,
      async () => {
        const purchase = { purchase_id: crypto.randomUUID(), date: this.date, shop_id: shop && this.id(shop) };
        for (const { what, qty, zl } of items) {
          const total = Math.round(zl * GROSZ_PER_ZLOTY);
          if (isYarn(what)) {
            const yarn = { kind: "yarn", ...data.YARNS[what], qty, total };
            await this.act("item.add", { ...purchase, ...yarn });
            continue;
          }
          const m = data.MATERIALS[what],
            amount = m.kind === "glue" ? { qty, can_g: data.CAN_G } : { qty: Math.round(qty * UNIT[m.kind]) };
          const known = this.ids.get(what),
            item = { ...purchase, ...m, ...amount, total, material_id: known };
          if (known) await this.act("item.add", item);
          else await this.add(what, "materials", "item.add", item);
        }
      },
    ]);
  }

  private canvases(): Task[] {
    return data.CANVASES.flatMap((c, i): Task[] => {
      const canvas = `canvas ${i}`,
        frame = data.FRAMES[c.frame];
      const area = c.rugs.reduce((sum, r) => sum + r.w * r.l, 0),
        glue = async () => (c.unweighed ? { no_weight: true } : { cans: await this.weighCans(area * GLUE_G_PER_CM2) });
      const start = async () => {
        const [{ number }] = await this.all<{ number: number }>(
          "SELECT COALESCE(MAX(number), 0) + 1 AS number FROM canvases",
        );
        await this.add(canvas, "canvases", "canvas.stretch", {
          frame_id: this.id(c.frame),
          number,
          date: this.date,
          material_id: this.id("canvas"),
        });
        const picture = drawMockup({ w: frame.work_w_cm, l: frame.work_l_cm }, c.rugs);
        await this.commit("canvas.mockup", async (tx) => {
          const saved = await saveMockup(tx, this.env.FILES, this.id(canvas), picture);
          this.files.push(saved.key);
          return saved.data;
        });
        for (const r of c.rugs) {
          const place = { canvas_id: this.id(canvas), name: r.name, width_cm: r.w, length_cm: r.l };
          await this.add(r.name, "rugs", "rug.add", place);
        }
      };
      const tuftedBy = c.torn ?? c.glued ?? c.off;
      const tasks: Task[] = [[c.start, start]];
      c.rugs.forEach((r, n) => {
        const day = c.start - 1 - n;
        tasks.push([day, () => this.takeYarn(r)]);
        if (tuftedBy !== undefined) tasks.push([tuftedBy, () => this.returnYarn(r)]);
        if (c.off !== undefined) tasks.push(...this.afterFrame(r));
      });
      const canvas_id = () => this.id(canvas);
      if (c.torn) tasks.push([c.torn, () => this.act("canvas.tear", { canvas_id: canvas_id() })]);
      if (c.glued)
        tasks.push([c.glued, async () => this.act("canvas.glue", { canvas_id: canvas_id(), ...(await glue()) })]);
      if (c.off !== undefined)
        tasks.push([
          c.off,
          async () => this.act("canvas.unframe", { canvas_id: canvas_id(), ...(!c.glued && (await glue())) }),
        ]);
      return tasks;
    });
  }

  /** Стрижка, ткань, продажа. */
  private afterFrame(r: RugData): Task[] {
    const tasks: Task[] = [],
      act = (day: number, type: string, p: () => object = () => ({})) =>
        tasks.push([day, () => this.act(type, { rug_id: this.id(r.name), ...p() })]);
    const cloth = (scrap = false) => ({
      has_backing: true,
      scrap,
      backing_id: this.id("backing"),
      backing_w: r.w,
      backing_l: r.l,
      stick_id: this.id("stick"),
      stick_qty: Math.max(1, Math.round((r.w * r.l) / 1000)),
    });
    if (r.shearing) act(r.shearing, "rug.shear");
    if (r.spoiled) act(r.spoiled.day, "rug.spoil", () => ({ comment: r.spoiled!.comment }));
    if (r.ready) {
      const { day, backing } = r.ready;
      if (!r.shearing) act(day + 1, "rug.shear");
      act(day, "rug.finish", () => (backing === "none" ? { has_backing: false } : cloth(backing === "scrap")));
    }
    if (r.status) act(r.ready!.day, "rug.status", () => ({ status_id: this.id(r.status!) }));
    const platforms = r.listed?.platforms ?? [r.sale?.platform ?? "olx"];
    const places = (zl: number) => ({ places: platforms.map((platform_id) => ({ platform_id, price: grosz(zl) })) });
    if (r.listed) act(r.listed.day, "rug.list", () => places(r.listed!.zl));
    if (r.sale) {
      const { day, zl, fee, shipping, ...sale } = r.sale;
      act(day, "rug.sell", () => ({
        ...sale,
        price: grosz(zl),
        date: this.date,
        ...(fee && { fee: grosz(fee) }),
        ...(shipping && { shipping: grosz(shipping) }),
        ...(r.ready!.backing === "none" && cloth()),
      }));
    }
    if (r.returned) {
      const { day, comment, relist } = r.returned;
      act(day, "rug.return", () => ({ date: this.date, comment }));
      act(day - 2, "rug.list", () => places(relist));
    }
    return tasks;
  }

  private async yarnId(key: YarnKey) {
    const { brand, model, color } = data.YARNS[key];
    const sql = "SELECT id FROM yarns WHERE brand = ? AND model = ? AND color = ?";
    return (await this.all<{ id: string }>(sql, brand, model, color))[0].id;
  }

  /** Берёт на ковёр мотки с запасом: сначала начатые, потом целые. */
  private async takeYarn(r: RugData) {
    const skein_ids: string[] = [];
    for (const [key, grams] of need(r)) {
      let rest = grams;
      const shelf = await this.all<SkeinRow>(
        "SELECT * FROM skeins WHERE yarn_id = ? AND state = 'shelf' ORDER BY weight_g = full_g, rowid",
        await this.yarnId(key),
      );
      for (const s of shelf) {
        if (rest <= 0) break;
        skein_ids.push(s.id);
        rest -= s.weight_g;
      }
      if (rest > 0) throw new Error(`Для «${r.name}» не хватает пряжи ${yarnName(data.YARNS[key])}: ${rest} г`);
    }
    await this.act("skein.take", { rug_id: this.id(r.name), skein_ids });
  }

  /** Сдаёт остатки: сколько ушло, считаем по площади ковра. */
  private async returnYarn(r: RugData) {
    const yarns = [];
    for (const [key, grams] of need(r)) {
      const yarn_id = await this.yarnId(key),
        taken = await this.all<SkeinRow>(
          "SELECT * FROM skeins WHERE yarn_id = ? AND rug_id = ? ORDER BY weight_g = full_g, rowid",
          yarn_id,
          this.id(r.name),
        );
      const left = taken.reduce((sum, s) => sum + s.weight_g, 0) - grams,
        { full_g } = taken[0];
      yarns.push({ yarn_id, full_g, whole: Math.floor(left / full_g), left: left % full_g ? [left % full_g] : [] });
    }
    await this.act("skein.return", { rug_id: this.id(r.name), yarns });
  }

  /** Вес банок до и после: сначала начатая, если её не хватило, открываем новую. */
  private async weighCans(grams: number) {
    let rest = Math.round(grams);
    const cans = [];
    for (const c of await this.all<GlueCan>(
      "SELECT * FROM glue_cans WHERE material_id = ? AND left_g > 0 ORDER BY tare_g IS NULL, rowid",
      this.id("glue"),
    )) {
      if (!rest) break;
      const before_g = c.left_g + (c.tare_g ?? EMPTY_CAN_G),
        finished = rest >= c.left_g;
      cans.push({ can_id: c.id, before_g, ...(finished ? { finished } : { after_g: before_g - rest }) });
      rest -= Math.min(rest, c.left_g);
    }
    return cans;
  }

  private writeOffs(): Task[] {
    const manual = data.WRITEOFFS.map(({ day, what, qty, ...details }): Task => [
      day,
      async () => {
        const base = { ...details, date: this.date };
        if (isYarn(what)) {
          const skeins = await this.all<SkeinRow>(
            "SELECT * FROM skeins WHERE yarn_id = ? AND state = 'shelf' ORDER BY weight_g = full_g, rowid",
            await this.yarnId(what),
          );
          return this.act("stock.writeoff", { ...base, qty, skein_ids: skeins.map((s) => s.id) });
        }
        if (what === "glue") {
          const cans = await this.all<GlueCan>(
            "SELECT * FROM glue_cans WHERE material_id = ? AND left_g > 0 ORDER BY tare_g IS NULL, rowid",
            this.id(what),
          );
          return this.act("stock.writeoff", { ...base, qty, can_ids: cans.map((c) => c.id) });
        }
        const amount = Math.round(qty * UNIT[data.MATERIALS[what].kind]);
        return this.act("stock.writeoff", { ...base, qty: amount, material_id: this.id(what) });
      },
    ]);
    const spray = data.SPRAY_EMPTY.map((day): Task => [
      day,
      () => this.act("spray.empty", { material_id: this.id("spray") }),
    ]);
    return [...manual, ...spray];
  }

  private plan(): Task[] {
    return data.MINIMUMS.map(({ what, min, order }): Task => [
      40,
      async () => {
        // В плане клей считают банками, остальное в единицах склада.
        const unit = isYarn(what) || what === "glue" ? 1 : UNIT[data.MATERIALS[what].kind];
        await this.act("plan.add", {
          ...(isYarn(what) ? { yarn_id: await this.yarnId(what) } : { material_id: this.id(what) }),
          min_qty: min * unit,
          ...(order && { order_qty: order * unit }),
        });
      },
    ]);
  }

  /** Созданные строки берём из журнала отмены: туда попадает каждая. */
  async created(): Promise<Manifest> {
    const events = await this.all<{ seq: number; undo: string }>(
      "SELECT seq, undo FROM events WHERE user_id = ?",
      this.userId,
    );
    const rows: Manifest["rows"] = {};
    for (const e of events)
      for (const u of JSON.parse(e.undo) as { t: string; id: string; before: object | null }[])
        if (!u.before) (rows[u.t] ??= []).push(u.id);
    return { userId: this.userId, seqs: events.map((e) => e.seq), rows, files: this.files };
  }
}

const isYarn = (what: YarnKey | MaterialKey): what is YarnKey => what in data.YARNS;
const grosz = (zl: number) => Math.round(zl * GROSZ_PER_ZLOTY);
/** Сколько граммов каждой пряжи уйдёт на ковёр. */
const need = (r: RugData) =>
  Object.entries(r.yarn).map(([key, part]) => [key as YarnKey, Math.round(r.w * r.l * YARN_G_PER_CM2 * part)] as const);
