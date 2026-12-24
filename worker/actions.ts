import { AppError, type Row, Tx } from "./tx";

type In = Record<string, any>;
const bad = (): never => { throw new AppError("bad_input"); };
const int = (v: unknown, min: number, max = 100_000_000): number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : bad();
const str = (v: unknown, max = 120): string => (typeof v === "string" && v.trim() && v.trim().length <= max ? v.trim() : bad());
const date = (v: unknown): string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : bad();
const must = (ok: unknown, code: string) => { if (!ok) throw new AppError(code); };

async function shopId(tx: Tx, id: unknown): Promise<string | null> {
  return id ? (await tx.get("shops", id)).id : null;
}

/** Списывает материал по средней цене остатка. */
async function consume(tx: Tx, kinds: string[], materialId: unknown, qty: number, link: Row) {
  const m = await tx.get("materials", materialId);
  if (!kinds.includes(m.kind)) bad();
  const s = await tx.db.prepare("SELECT COALESCE(SUM(qty),0) AS q, COALESCE(SUM(cost),0) AS c FROM moves WHERE material_id = ?")
    .bind(m.id).first<{ q: number; c: number }>();
  must(s && s.q >= qty, "not_enough");
  tx.insert("moves", { material_id: m.id, qty: -qty, cost: -Math.round((s!.c * qty) / s!.q), canvas_id: null, rug_id: null, ...link });
}

async function frameInput(tx: Tx, p: In, ownId = "") {
  const name = str(p.name, 60);
  const { results } = await tx.db.prepare("SELECT id, name FROM frames WHERE removed = 0").all<{ id: string; name: string }>();
  must(!results.some((f) => f.id !== ownId && f.name.toLowerCase() === name.toLowerCase()), "frame_name_taken");
  const row = { name, width_cm: int(p.width_cm, 1, 2000), length_cm: int(p.length_cm, 1, 5000), work_w_cm: int(p.work_w_cm, 1), work_l_cm: int(p.work_l_cm, 1) };
  must(row.work_w_cm <= row.width_cm && row.work_l_cm <= row.length_cm, "work_too_big");
  return row;
}

/** Приклейка антискользящей ткани: сама ткань (или бесплатный обрезок), баллончик и палочки. */
async function glueBacking(tx: Tx, p: In, rug: Row): Promise<Row> {
  const link = { rug_id: rug.id }, scrap = p.scrap === true;
  if (!scrap) await consume(tx, ["backing"], p.backing_id, int(p.backing_w, 1, 2000) * int(p.backing_l, 1, 5000), link);
  if (p.spray_id) await consume(tx, ["spray"], p.spray_id, int(p.spray_qty, 1), link);
  if (p.stick_id) await consume(tx, ["stick"], p.stick_id, int(p.stick_qty, 1), link);
  return { has_backing: 1, scrap_backing: scrap ? 1 : 0 };
}

const KINDS = ["yarn", "canvas", "backing", "glue", "spray", "stick", "tool"];
type Product = { kind: string; name: string; yarn_id: string | null; material_id: string | null; skein_g: number };
const yarnName = (y: Row) => `${y.color}, ${y.model}`;
const yarnInput = (p: In) => ({
  brand: str(p.brand), model: str(p.model), color: str(p.color),
  hex: /^#[0-9a-f]{6}$/i.test(p.hex) ? (p.hex as string) : bad(), skein_g: int(p.skein_g, 1, 10000), skein_m: int(p.skein_m, 1, 100000),
});
const amounts = (p: In) => ({ qty: int(p.qty, 1, p.kind === "yarn" ? 500 : undefined), total: int(p.total, 0) });
/** Делит сумму на n мотков без потери грошей. */
const share = (total: number, n: number, i: number) => Math.floor(total / n) + (i < total % n ? 1 : 0);
const untouched = (s: Row) => s.state === "shelf" && s.weight_g === s.full_g;

/** Дата и магазин. Номер закупки придумывает окно, поэтому все его товары попадают в одну закупку. */
async function saveHeader(tx: Tx, p: In): Promise<string> {
  const id: string = typeof p.purchase_id === "string" && /^[0-9a-f-]{36}$/.test(p.purchase_id) ? p.purchase_id : bad();
  const row = { bought_on: date(p.date), shop_id: await shopId(tx, p.shop_id) };
  const old = await tx.db.prepare("SELECT * FROM purchases WHERE id = ?").bind(id).first<Row>();
  if (!old) tx.insert("purchases", { id, ...row });
  else if (old.bought_on !== row.bought_on || old.shop_id !== row.shop_id) tx.update("purchases", old, row);
  return id;
}

/** Выбранный или новый товар. */
async function product(tx: Tx, p: In): Promise<Product> {
  if (p.kind === "yarn") {
    const y = p.yarn_id ? await tx.get("yarns", p.yarn_id) : yarnInput(p);
    return { kind: "yarn", name: yarnName(y), yarn_id: y.id ?? tx.insert("yarns", y), material_id: null, skein_g: y.skein_g };
  }
  if (!KINDS.includes(p.kind)) bad();
  const m = p.material_id ? await tx.get("materials", p.material_id) : { kind: p.kind as string, name: str(p.name) };
  if (m.kind !== p.kind) bad();
  return { kind: m.kind, name: m.name, yarn_id: null, material_id: m.id ?? tx.insert("materials", m), skein_g: 0 };
}

const addSkein = (tx: Tx, item_id: string, yarn_id: string, g: number, cost: number) =>
  tx.insert("skeins", { yarn_id, item_id, full_g: g, weight_g: g, cost, state: "shelf", rug_id: null });

function stockIn(tx: Tx, item_id: string, what: Product, qty: number, total: number) {
  if (what.yarn_id) for (let i = 0; i < qty; i++) addSkein(tx, item_id, what.yarn_id, what.skein_g, share(total, qty, i));
  else tx.insert("moves", { material_id: what.material_id, qty, cost: total, canvas_id: null, rug_id: null, item_id });
}

/** Полностью убирает приход товара со склада. Нельзя, если что-то из него уже ушло в работу. */
async function stockOut(tx: Tx, item: Row) {
  if (item.yarn_id) {
    const { results } = await tx.db.prepare("SELECT * FROM skeins WHERE item_id = ?").bind(item.id).all<Row>();
    must(results.every(untouched), "item_used");
    for (const s of results) await tx.remove("skeins", s.id as string);
  } else {
    const all = await movesOf(tx, item.material_id), mine = all.find((m) => m.item_id === item.id)!;
    await tx.remove("moves", mine.id as string);
    recost(tx, all.filter((m) => m !== mine));
  }
}

const movesOf = async (tx: Tx, material: unknown) => (await tx.db.prepare("SELECT * FROM moves WHERE material_id = ? ORDER BY rowid").bind(material).all<Row>()).results;

/** Проходит движения по порядку и пересчитывает стоимость расходов после правки прихода. */
function recost(tx: Tx, moves: Row[]) {
  let q = 0, c = 0;
  for (const m of moves) {
    const qty = m.qty as number;
    let cost = m.cost as number;
    if (qty < 0) {
      must(q >= -qty, "item_used");
      cost = -Math.round((c * -qty) / q);
      if (cost !== m.cost) tx.update("moves", m, { cost });
    }
    q += qty; c += cost;
  }
}

/** Товар, который завели по ошибке и нигде больше не использовали, убираем и из списков. */
async function dropOrphan(tx: Tx, item: Row) {
  const [table, col, links] = item.yarn_id ? (["yarns", "yarn_id", "skeins"] as const) : (["materials", "material_id", "moves"] as const);
  const used = await tx.db.prepare(`SELECT 1 FROM purchase_items WHERE ${col} = ?1 AND id <> ?2 UNION ALL SELECT 1 FROM ${links} WHERE ${col} = ?1 AND item_id IS NOT ?2`).bind(item[col], item.id).first();
  if (!used) await tx.remove(table, item[col] as string);
}

/** Правка купленной пряжи: описание, число мотков, цена. Себестоимость уже связанных ковров пересчитывается. */
async function editYarn(tx: Tx, item: Row, p: In, qty: number, total: number): Promise<string> {
  const yarn = await tx.get("yarns", item.yarn_id), next = yarnInput(p);
  const { results: all } = await tx.db.prepare("SELECT * FROM skeins WHERE yarn_id = ? ORDER BY rowid").bind(yarn.id).all<Row>();
  if (next.skein_g !== yarn.skein_g) {
    must(all.every(untouched), "skein_g_used");
    for (const s of all) { tx.update("skeins", s, { full_g: next.skein_g, weight_g: next.skein_g }); s.full_g = s.weight_g = next.skein_g; }
  }
  tx.update("yarns", yarn, next);
  let mine = all.filter((s) => s.item_id === item.id);
  const extra = mine.length - qty;
  if (extra > 0) {
    const fresh = mine.filter(untouched);
    must(fresh.length >= extra, "item_used");
    const gone = fresh.slice(-extra);
    for (const s of gone) await tx.remove("skeins", s.id as string);
    mine = mine.filter((s) => !gone.includes(s));
  }
  const { results: usage } = await tx.db.prepare("SELECT u.* FROM yarn_usage u JOIN skeins s ON s.id = u.skein_id WHERE s.item_id = ?").bind(item.id).all<Row>();
  mine.forEach((s, i) => {
    const cost = share(total, qty, i);
    if (cost === s.cost) return;
    tx.update("skeins", s, { cost });
    for (const u of usage) if (u.skein_id === s.id) tx.update("yarn_usage", u, { cost: Math.round((cost * (u.grams as number)) / (s.full_g as number)) });
  });
  for (let i = mine.length; i < qty; i++) addSkein(tx, item.id as string, yarn.id, next.skein_g, share(total, qty, i));
  return yarnName(next);
}

async function editMaterial(tx: Tx, item: Row, p: In, qty: number, total: number): Promise<string> {
  const m = await tx.get("materials", item.material_id), name = str(p.name);
  if (m.kind !== p.kind) bad();
  if (name !== m.name) tx.update("materials", m, { name });
  const all = await movesOf(tx, m.id), mine = all.find((x) => x.item_id === item.id)!;
  tx.update("moves", mine, { qty, cost: total });
  recost(tx, all.map((x) => (x === mine ? { ...x, qty, cost: total } : x)));
  return name;
}

function shopInput(p: In) {
  const platform = ["allegro", "aliexpress", "site", "offline", "other"].includes(p.platform) ? (p.platform as string) : bad();
  const kinds: unknown[] = Array.isArray(p.kinds) ? [...new Set(p.kinds)] : bad();
  must(kinds.length, "choose_kinds");
  if (!kinds.every((k) => KINDS.includes(k as string))) bad();
  const url = p.url ? str(p.url, 500) : "";
  must(url ? /^https?:\/\/[^\s]+$/i.test(url) : platform === "offline" || platform === "other", "bad_url");
  return { name: str(p.name), url, platform, kinds: KINDS.filter((k) => kinds.includes(k)).join(","), comment: p.comment ? str(p.comment, 200) : "" };
}

export const actions: Record<string, (tx: Tx, p: In) => Promise<object>> = {
  /** Записывает товар в закупку. Закупка создаётся вместе с первым товаром. */
  async "item.add"(tx, p) {
    const purchase_id = await saveHeader(tx, p), what = await product(tx, p), { qty, total } = amounts(p);
    const item_id = tx.insert("purchase_items", { purchase_id, yarn_id: what.yarn_id, material_id: what.material_id, qty, total });
    stockIn(tx, item_id, what, qty, total);
    return { name: what.name, kind: what.kind, qty };
  },

  async "item.edit"(tx, p) {
    const item = await tx.get("purchase_items", p.item_id), { qty, total } = amounts(p);
    await saveHeader(tx, { ...p, purchase_id: item.purchase_id });
    const same = p.kind === "yarn" ? p.yarn_id && p.yarn_id === item.yarn_id : p.material_id && p.material_id === item.material_id;
    if (same) {
      const name = p.kind === "yarn" ? await editYarn(tx, item, p, qty, total) : await editMaterial(tx, item, p, qty, total);
      tx.update("purchase_items", item, { qty, total });
      return { name, kind: p.kind, qty };
    }
    // Выбрали другой товар: старый приход убираем целиком, новый записываем.
    const what = await product(tx, p);
    await stockOut(tx, item);
    tx.update("purchase_items", item, { yarn_id: what.yarn_id, material_id: what.material_id, qty, total });
    stockIn(tx, item.id, what, qty, total);
    await dropOrphan(tx, item);
    return { name: what.name, kind: what.kind, qty };
  },

  async "item.remove"(tx, p) {
    const item = await tx.get("purchase_items", p.item_id);
    const what = await product(tx, item.yarn_id ? { kind: "yarn", yarn_id: item.yarn_id } : { kind: (await tx.get("materials", item.material_id)).kind, material_id: item.material_id });
    await stockOut(tx, item);
    await tx.remove("purchase_items", item.id);
    await dropOrphan(tx, item);
    if (!(await tx.db.prepare("SELECT 1 FROM purchase_items WHERE purchase_id = ? AND id <> ?").bind(item.purchase_id, item.id).first())) await tx.remove("purchases", item.purchase_id);
    return { name: what.name, kind: what.kind, qty: item.qty };
  },

  /** Дата и магазин закупки. */
  async "purchase.edit"(tx, p) {
    await tx.get("purchases", p.purchase_id);
    await saveHeader(tx, p);
    return { date: p.date };
  },

  /** Начатый моток, которого не было в учёте. */
  async "yarn.add_open"(tx, p) {
    const yarn = await tx.get("yarns", p.yarn_id);
    const weight_g = int(p.weight_g, 1, yarn.skein_g);
    const last = await tx.db.prepare("SELECT cost FROM skeins WHERE yarn_id = ? ORDER BY rowid DESC LIMIT 1").bind(yarn.id).first<{ cost: number }>();
    tx.insert("skeins", { yarn_id: yarn.id, item_id: null, full_g: yarn.skein_g, weight_g, cost: last?.cost ?? 0, state: "shelf", rug_id: null });
    return { name: `${yarn.color}, ${yarn.model}`, grams: weight_g };
  },

  async "skein.adjust"(tx, p) {
    const s = await tx.get("skeins", p.skein_id), yarn = await tx.get("yarns", s.yarn_id);
    must(s.state === "shelf", "skein_busy");
    const w = int(p.weight_g, 0, s.full_g);
    tx.update("skeins", s, { weight_g: w, state: w ? "shelf" : "used" });
    return { name: `${yarn.color}, ${yarn.model}`, from: s.weight_g, to: w };
  },

  async "shop.add"(tx, p) {
    const row = shopInput(p);
    tx.insert("shops", row);
    return { name: row.name };
  },

  async "shop.edit"(tx, p) {
    const shop = await tx.get("shops", p.shop_id), row = shopInput(p);
    tx.update("shops", shop, row);
    return { name: row.name };
  },

  async "frame.add"(tx, p) {
    const row = await frameInput(tx, p);
    tx.insert("frames", row);
    return { name: row.name };
  },

  async "frame.edit"(tx, p) {
    const f = await tx.get("frames", p.frame_id);
    must(!f.removed, "not_found");
    const row = await frameInput(tx, p, f.id);
    tx.update("frames", f, row);
    return { name: row.name };
  },

  /** Рама только скрывается: старые полотна должны помнить, на чём их натягивали. */
  async "frame.remove"(tx, p) {
    const f = await tx.get("frames", p.frame_id);
    must(!f.removed, "not_found");
    must(!(await tx.db.prepare("SELECT 1 FROM canvases WHERE frame_id = ? AND stage IN ('tufting','glued')").bind(f.id).first()), "frame_busy");
    tx.update("frames", f, { removed: 1 });
    return { name: f.name };
  },

  async "canvas.stretch"(tx, p) {
    must(p.frame_id, "no_frame");
    const frame = await tx.get("frames", p.frame_id);
    must(!frame.removed, "not_found");
    must(!(await tx.db.prepare("SELECT 1 FROM canvases WHERE frame_id = ? AND stage IN ('tufting','glued')").bind(frame.id).first()), "canvas_active");
    const number = int(p.number, 1, 1_000_000);
    must(!(await tx.db.prepare("SELECT 1 FROM canvases WHERE number = ?").bind(number).first()), "number_taken");
    const canvas_id = tx.insert("canvases", { number, stretched_on: date(p.date), width_cm: frame.width_cm, length_cm: frame.length_cm, work_w_cm: frame.work_w_cm, work_l_cm: frame.work_l_cm, stage: "tufting", frame_id: frame.id });
    await consume(tx, ["canvas"], p.material_id, frame.width_cm * frame.length_cm, { canvas_id });
    return { number, frame: frame.name };
  },

  async "canvas.mockup_remove"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.mockup, "not_found");
    tx.update("canvases", c, { mockup: null });
    return { number: c.number };
  },

  async "rug.add"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.stage === "tufting", "wrong_stage");
    const name = str(p.name), w = int(p.width_cm, 1), l = int(p.length_cm, 1);
    must((w <= c.work_w_cm && l <= c.work_l_cm) || (l <= c.work_w_cm && w <= c.work_l_cm), "rug_too_big");
    tx.insert("rugs", { canvas_id: c.id, name, width_cm: w, length_cm: l, stage: "tufting" });
    return { rug: name, number: c.number };
  },

  async "skein.take"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "tufting", "wrong_stage");
    const ids: unknown[] = Array.isArray(p.skein_ids) ? [...new Set(p.skein_ids)] : [];
    if (!ids.length || ids.length > 200) bad();
    let grams = 0;
    for (const id of ids) {
      const s = await tx.get("skeins", id);
      must(s.state === "shelf", "skein_busy");
      grams += s.weight_g;
      tx.update("skeins", s, { state: "rug", rug_id: rug.id });
    }
    return { rug: rug.name, count: ids.length, grams };
  },

  /** Возврат: нетронутый, закончился или остаток с весом. Остаток можно сразу передать следующему ковру. */
  async "skein.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    const items: In[] = Array.isArray(p.items) ? p.items : [];
    if (!items.length || items.length > 200 || new Set(items.map((i) => i.skein_id)).size !== items.length) bad();
    let used = 0;
    for (const it of items) {
      const s = await tx.get("skeins", it.skein_id);
      must(s.state === "rug" && s.rug_id === rug.id, "skein_busy");
      const left = it.result === "untouched" ? s.weight_g : it.result === "used" ? 0 : it.result === "left" ? int(it.weight_g, 1) : bad();
      must(left <= s.weight_g, "weight_too_big");
      let next: Row = left ? { state: "shelf", rug_id: null } : { state: "used", rug_id: null };
      if (left && it.to_rug_id) {
        const to = await tx.get("rugs", it.to_rug_id);
        must(to.stage === "tufting" && to.canvas_id === rug.canvas_id && to.id !== rug.id, "wrong_stage");
        next = { state: "rug", rug_id: to.id };
      }
      const grams = s.weight_g - left;
      if (grams) tx.insert("yarn_usage", { skein_id: s.id, rug_id: rug.id, grams, cost: Math.round((s.cost * grams) / s.full_g) });
      used += grams;
      tx.update("skeins", s, { weight_g: left, ...next });
    }
    return { rug: rug.name, count: items.length, grams: used };
  },

  async "rug.tufted"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "tufting", "wrong_stage");
    must(!(await tx.db.prepare("SELECT 1 FROM skeins WHERE rug_id = ?").bind(rug.id).first()), "return_yarn_first");
    tx.update("rugs", rug, { stage: "tufted" });
    return { rug: rug.name };
  },

  async "canvas.glue"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.stage === "tufting" || c.stage === "glued", "wrong_stage");
    const n = await tx.db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(stage = 'tufting'),0) AS open FROM rugs WHERE canvas_id = ?").bind(c.id).first<{ n: number; open: number }>();
    must(n && n.n > 0 && n.open === 0, "rugs_not_tufted");
    const ml = int(p.ml, 1);
    await consume(tx, ["glue"], p.material_id, ml, { canvas_id: c.id });
    tx.update("canvases", c, { stage: "glued" });
    return { number: c.number, ml };
  },

  async "canvas.cut"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.stage === "glued", "wrong_stage");
    const { results } = await tx.db.prepare("SELECT * FROM rugs WHERE canvas_id = ?").bind(c.id).all<Row>();
    tx.update("canvases", c, { stage: "cut" });
    for (const r of results) tx.update("rugs", r, { stage: "wait_shear" });
    return { number: c.number, count: results.length };
  },

  /** Полотно порвалось: списывается со всеми коврами, рама освобождается. Целую пряжу сначала возвращают. */
  async "canvas.tear"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.stage === "tufting" || c.stage === "glued", "wrong_stage");
    must(!(await tx.db.prepare("SELECT 1 FROM skeins WHERE rug_id IN (SELECT id FROM rugs WHERE canvas_id = ?)").bind(c.id).first()), "return_yarn_all");
    const { results } = await tx.db.prepare("SELECT * FROM rugs WHERE canvas_id = ?").bind(c.id).all<Row>();
    tx.update("canvases", c, { stage: "torn" });
    for (const r of results) tx.update("rugs", r, { stage: "scrapped" });
    return { number: c.number, count: results.length };
  },

  async "rug.shear"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "wait_shear", "wrong_stage");
    tx.update("rugs", rug, { stage: "shearing" });
    return { rug: rug.name };
  },

  /** Стрижка закончена. Обязательно указать, приклеена ли уже ткань. */
  async "rug.finish"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "shearing", "wrong_stage");
    must(typeof p.has_backing === "boolean", "choose_backing");
    tx.update("rugs", rug, { stage: "ready", ...(p.has_backing ? await glueBacking(tx, p, rug) : {}) });
    return { rug: rug.name, has_backing: p.has_backing };
  },

  /** Приклеить ткань позже: на складе, в продаже или уже проданному ковру. */
  async "rug.back"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must((rug.stage === "ready" || rug.stage === "sold") && !rug.has_backing, "wrong_stage");
    tx.update("rugs", rug, await glueBacking(tx, p, rug));
    return { rug: rug.name };
  },

  async "rug.list"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && !rug.listed, "wrong_stage");
    const price = int(p.price, 0);
    tx.update("rugs", rug, { listed: 1, list_price: price });
    return { rug: rug.name, price };
  },

  async "rug.unlist"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && rug.listed, "wrong_stage");
    tx.update("rugs", rug, { listed: 0 });
    return { rug: rug.name };
  },

  async "rug.sell"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready", "wrong_stage");
    const price = int(p.price, 0);
    tx.update("rugs", rug, { stage: "sold", listed: 0, sold_price: price, sold_on: date(p.date) });
    return { rug: rug.name, price };
  },
};
