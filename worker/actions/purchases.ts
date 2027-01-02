import { type Kind, KINDS, type MaterialKind, MAX_LENGTH, SERVICE_NAME } from "../../shared/domain";
import { isNewCan } from "../../shared/glue";
import type { EventData, MaterialRow, PurchaseItem, PurchaseRow, Yarn } from "../../shared/types";
import { sameName } from "../../shared/names";
import { sameYarn, yarnName } from "../../shared/yarn";
import { must } from "../errors";
import { bad, date, hexColor, type Input, int, oneOf, optionalText, optionalTitle, title } from "../input";
import { catalogued, mergeYarn, mustBeNewColor, mustDiffer, twinOf } from "../catalog";
import { addCan } from "../glue";
import { addSkein, recost, share, stockOut, untouched, yarnCost } from "../stock";
import type { Tx } from "../tx";
import type { ActionGroup } from "./types";

const MAX_SKEINS = 500;
const MAX_SKEIN_G = 10_000;
const MAX_SKEIN_M = 100_000;
const MAX_CANS = 100;
const MAX_CAN_G = 50_000;

/** Что лежит в строке закупки: либо пряжа, либо материал. isService: обслуживание, на склад не приходит. */
type Product = { kind: Kind; name: string; isService?: boolean } & (
  { yarn_id: string; material_id: null; skein_g: number } | { yarn_id: null; material_id: string }
);

/** Похожее название уже есть, но человек подтвердил, что это другой товар. */
const isNewName = (p: Input) => p.new_name === true;
const yarnInput = (p: Input) => ({
  brand: title(p.brand, MAX_LENGTH.name),
  model: title(p.model, MAX_LENGTH.name),
  color: title(p.color, MAX_LENGTH.name),
  color_name: optionalTitle(p.color_name, MAX_LENGTH.name),
  hex: hexColor(p.hex),
  skein_g: int(p.skein_g, 1, MAX_SKEIN_G),
  skein_m: int(p.skein_m, 1, MAX_SKEIN_M),
});

/** Введённая пряжа. Новая сама попадает в список известной. Если такая там уже есть, это она же:
 *  обновляем только цвет, вес и длину нового мотка. */
async function enteredYarn(tx: Tx, p: Input): Promise<Yarn> {
  const input = yarnInput(p),
    yarn = { ...input, ...(await catalogued(tx, input, isNewName(p))) },
    yarns = await tx.all("yarns"),
    known = yarns.find((y) => sameYarn(y, yarn));
  if (!known) {
    mustBeNewColor(yarns, yarn, isNewName(p));
    const row = { ...yarn, removed: 0 };
    return { ...row, id: tx.insert("yarns", row) };
  }
  const { hex, skein_g, skein_m } = yarn,
    patch = { hex, skein_g, skein_m, color_name: yarn.color_name || known.color_name, removed: 0 };
  tx.update("yarns", known, patch);
  return { ...known, ...patch };
}

/** Пряжа, выбранная из списка. Вес мотка мог быть и другим: запоминаем его для следующей закупки. */
async function chosenYarn(tx: Tx, p: Input): Promise<Yarn> {
  const yarn = await tx.get("yarns", p.yarn_id),
    skein_g = p.skein_g == null ? yarn.skein_g : int(p.skein_g, 1, MAX_SKEIN_G);
  if (skein_g !== yarn.skein_g) tx.update("yarns", yarn, { skein_g });
  return { ...yarn, skein_g };
}

/** can_g есть только у клея-основы: тогда qty это число банок. */
type Amounts = Pick<PurchaseItem, "qty" | "total" | "can_g">;
const maxQty: Partial<Record<string, number>> = { yarn: MAX_SKEINS, glue: MAX_CANS };
const isService = (p: Input) => p.service === true;
const amounts = (p: Input): Amounts => ({
  qty: isService(p) ? 1 : int(p.qty, 1, maxQty[String(p.kind)]),
  total: int(p.total, 0),
  can_g: p.kind === "glue" ? int(p.can_g, 1, MAX_CAN_G) : null,
});
/** Сколько прибавляется на склад: клей в граммах, остальное как купили. */
const stockQty = ({ qty, can_g }: Amounts) => qty * (can_g ?? 1);

/** В закупке уже есть товар, а не только обслуживание. */
const hasGoods = (tx: Tx, purchaseId: string) =>
  tx.exists(
    `SELECT 1 FROM purchase_items i LEFT JOIN materials m ON m.id = i.material_id
     WHERE i.purchase_id = ? AND COALESCE(m.service, 0) = 0`,
    purchaseId,
  );

/** Магазин закупки. Убранный можно только оставить там, где он уже стоял. */
async function shopOf(tx: Tx, p: Input, old?: PurchaseRow) {
  if (!p.shop_id) return null;
  const shop = await tx.get("shops", p.shop_id);
  must(!shop.removed || shop.id === old?.shop_id, "not_found");
  return shop.id;
}

/** Дата, магазин и комментарий. Номер закупки придумывает окно, поэтому все его товары попадают в одну закупку.
 *  Приходит ли закупка на склад, решают вместе с первым товаром: потом это не меняется. Обслуживание не товар.
 *  note: комментарий для истории, новый или чем его заменили. */
async function saveHeader(tx: Tx, p: Input): Promise<PurchaseRow & { note: EventData }> {
  const id = typeof p.purchase_id === "string" && /^[0-9a-f-]{36}$/.test(p.purchase_id) ? p.purchase_id : bad();
  const isKnown = await tx.exists("SELECT 1 FROM purchases WHERE id = ?", id),
    old = isKnown ? await tx.get("purchases", id) : undefined,
    row = { bought_on: date(p.date), shop_id: await shopOf(tx, p, old) };
  if (!old) {
    const comment = optionalText(p.comment, MAX_LENGTH.comment),
      added = { id, ...row, off_stock: p.off_stock === true ? 1 : 0, comment };
    tx.insert("purchases", added);
    return { ...added, note: comment ? { comment } : {} };
  }
  const next = {
    ...row,
    comment: p.comment === undefined ? old.comment : optionalText(p.comment, MAX_LENGTH.comment),
    off_stock: p.off_stock === undefined || (await hasGoods(tx, id)) ? old.off_stock : p.off_stock === true ? 1 : 0,
  };
  if ((Object.keys(next) as (keyof typeof next)[]).some((k) => old[k] !== next[k])) tx.update("purchases", old, next);
  const isSame = next.comment === old.comment;
  return {
    ...{ ...old, ...next },
    note: isSame ? {} : { changes: [{ field: "comment", from: old.comment, to: next.comment }] },
  };
}

/** Выбранный или новый товар. */
async function product(tx: Tx, p: Input): Promise<Product> {
  const kind = oneOf(p.kind, KINDS);
  if (kind === "yarn") {
    const yarn = p.yarn_id ? await chosenYarn(tx, p) : await enteredYarn(tx, p);
    return { kind, name: yarnName(yarn), yarn_id: yarn.id, material_id: null, skein_g: yarn.skein_g };
  }
  if (isService(p)) return kind === "tool" ? serviceOf(tx) : bad();
  if (p.material_id) return existingMaterial(tx, kind, p.material_id);
  const name = title(p.name, MAX_LENGTH.name),
    known = await sameMaterial(tx, kind, name, isNewName(p));
  return known
    ? { kind, name: known.name, yarn_id: null, material_id: known.id }
    : { kind, name, yarn_id: null, material_id: tx.insert("materials", { kind, name, service: 0 }) };
}

/** Всё обслуживание записано под одной строкой, она появляется с первой такой закупкой. */
async function serviceOf(tx: Tx): Promise<Product> {
  const row = { kind: "tool", name: SERVICE_NAME, service: 1 } as const,
    known = (await tx.all("materials", { kind: row.kind })).find((m) => m.service);
  return {
    ...{ kind: row.kind, name: row.name, isService: true, yarn_id: null },
    material_id: known?.id ?? tx.insert("materials", row),
  };
}

/** Материал с таким же названием, если его уже покупали. self: материал, который переименовывают. */
async function sameMaterial(
  tx: Tx,
  kind: MaterialKind,
  name: string,
  isConfirmed: boolean,
  self?: MaterialRow,
): Promise<MaterialRow | undefined> {
  const others = (await tx.all("materials", { kind })).filter((m) => m.id !== self?.id && !m.service),
    same = others.find((m) => sameName(m.name, name));
  if (!same)
    mustDiffer(
      name,
      others.map((m) => m.name),
      isConfirmed,
    );
  return same;
}

async function existingMaterial(tx: Tx, kind: Kind, id: unknown): Promise<Product> {
  const m = await tx.get("materials", id);
  if (m.kind !== kind || m.service) bad();
  return { kind, name: m.name, yarn_id: null, material_id: m.id };
}

/** Товар из уже записанной строки закупки. */
async function productOf(tx: Tx, item: PurchaseItem): Promise<Pick<Product, "kind" | "name" | "isService">> {
  if (item.yarn_id) return { kind: "yarn", name: yarnName(await tx.get("yarns", item.yarn_id)) };
  const { kind, name, service } = await tx.get("materials", item.material_id);
  return { kind, name, isService: !!service };
}
/** Подробности для истории. */
const described = ({ kind, name, isService }: Pick<Product, "kind" | "name" | "isService">, qty: number): EventData =>
  isService ? { name, kind, service: true } : { name, kind, qty };

const itemRow = (what: Product, bought: Amounts) => ({
  yarn_id: what.yarn_id,
  material_id: what.material_id,
  ...bought,
  skein_g: what.yarn_id === null ? null : what.skein_g,
});

function stockIn(tx: Tx, item_id: string, what: Product, bought: Amounts) {
  const { qty, total, can_g } = bought;
  if (what.yarn_id !== null) {
    for (let i = 0; i < qty; i++) addSkein(tx, item_id, what.yarn_id, what.skein_g, what.skein_g, share(total, qty, i));
    return;
  }
  tx.insert("moves", { material_id: what.material_id, qty: stockQty(bought), cost: total, item_id });
  if (can_g) for (let i = 0; i < qty; i++) addCan(tx, item_id, what.material_id, can_g);
}

/** Материал, который завели по ошибке и нигде больше не использовали (в плане закупки тоже), убираем и из списков.
 *  Пряжа остаётся известной, из списка её убирают в «Ещё». */
async function dropOrphan(tx: Tx, { id: item_id, material_id }: PurchaseItem) {
  if (!material_id) return;
  const used = await tx.exists(
    `SELECT 1 FROM purchase_items WHERE material_id = ?1 AND id <> ?2
     UNION ALL SELECT 1 FROM moves WHERE material_id = ?1 AND item_id IS NOT ?2
     UNION ALL SELECT 1 FROM minimums WHERE material_id = ?1`,
    material_id,
    item_id,
  );
  if (!used) await tx.remove("materials", material_id);
}

/** Правка купленной пряжи. Описание меняется у всех её мотков, а вес, число и цена только в этой закупке.
 *  Себестоимость уже связанных ковров пересчитывается. */
async function editYarn(tx: Tx, item: PurchaseItem, p: Input, { qty, total }: Amounts, isStocked: boolean) {
  const yarn = await tx.get("yarns", item.yarn_id),
    input = yarnInput(p),
    renamed = input.brand !== yarn.brand || input.model !== yarn.model,
    next = renamed ? { ...input, ...(await catalogued(tx, input, isNewName(p))) } : input;
  const others = (await tx.all("yarns")).filter((y) => y.id !== yarn.id),
    twin = twinOf(others, { ...yarn, ...next }, p.merge === true),
    target = twin ?? yarn;
  if (!twin && !sameYarn(yarn, next)) mustBeNewColor(others, next, isNewName(p));
  let mine = await tx.all("skeins", { item_id: item.id });
  const isReweighed = item.skein_g !== next.skein_g;
  if (isReweighed) {
    must(mine.every(untouched), "skein_g_used");
    const weight = { full_g: next.skein_g, weight_g: next.skein_g };
    for (const s of mine) tx.update("skeins", s, weight);
    mine = mine.map((s) => ({ ...s, ...weight }));
  }
  // Правка цены в старой закупке не должна менять вес, который подставляем в новую.
  // Если пряжа совпала с другой, описание остаётся от той.
  if (!twin) tx.update("yarns", yarn, isReweighed ? next : { ...next, skein_g: yarn.skein_g });

  const extra = mine.length - qty;
  if (extra > 0) {
    const fresh = mine.filter(untouched);
    must(fresh.length >= extra, "item_used");
    const gone = fresh.slice(-extra);
    for (const s of gone) await tx.remove("skeins", s.id);
    mine = mine.filter((s) => !gone.includes(s));
  }
  for (const [i, s] of mine.entries()) {
    const cost = share(total, qty, i);
    if (cost === s.cost) continue;
    tx.update("skeins", s, { cost });
    await recostUsage(tx, s.id, cost, s.full_g);
  }
  for (let i = mine.length; isStocked && i < qty; i++)
    addSkein(tx, item.id, target.id, next.skein_g, next.skein_g, share(total, qty, i));
  if (twin) await mergeYarn(tx, yarn, twin);
  return yarnName(next);
}

/** Цена мотка изменилась: пересчитывает то, что с него уже израсходовали. */
async function recostUsage(tx: Tx, skeinId: string, cost: number, full_g: number) {
  for (const u of await tx.all("yarn_usage", { skein_id: skeinId }))
    tx.update("yarn_usage", u, { cost: yarnCost(cost, u.grams, full_g) });
}

/** Правка купленных банок: вес нетто и количество. Трогать можно только те, из которых ещё не брали. */
async function editCans(tx: Tx, item: PurchaseItem, qty: number, can_g: number) {
  const cans = await tx.all("glue_cans", { item_id: item.id }),
    fresh = cans.filter(isNewCan),
    extra = Math.max(0, cans.length - qty);
  if (can_g !== item.can_g) must(fresh.length === cans.length, "can_g_used");
  must(fresh.length >= extra, "item_used");
  const gone = extra ? fresh.slice(-extra) : [];
  for (const c of gone) await tx.remove("glue_cans", c.id);
  if (can_g !== item.can_g)
    for (const c of cans) if (!gone.includes(c)) tx.update("glue_cans", c, { full_g: can_g, left_g: can_g });
  for (let i = cans.length; i < qty; i++) addCan(tx, item.id, item.material_id!, can_g);
}

async function editMaterial(tx: Tx, item: PurchaseItem, p: Input, bought: Amounts, isStocked: boolean) {
  const m = await tx.get("materials", item.material_id),
    name = title(p.name, MAX_LENGTH.name);
  if (m.kind !== p.kind || m.service) bad();
  if (name !== m.name) {
    must(!(await sameMaterial(tx, m.kind, name, isNewName(p), m)), "material_exists");
    tx.update("materials", m, { name });
  }
  if (!isStocked) return name;
  if (bought.can_g) await editCans(tx, item, bought.qty, bought.can_g);
  const qty = stockQty(bought),
    cost = bought.total;
  const all = await tx.all("moves", { material_id: m.id }),
    mine = all.find((x) => x.item_id === item.id)!;
  tx.update("moves", mine, { qty, cost });
  recost(
    tx,
    all.map((x) => (x === mine ? { ...x, qty, cost } : x)),
  );
  return name;
}

export const purchaseActions = {
  /** Записывает товар в закупку. Закупка создаётся вместе с первым товаром. */
  async "item.add"(tx, p) {
    const purchase = await saveHeader(tx, p),
      what = await product(tx, p),
      bought = amounts(p);
    const item_id = tx.insert("purchase_items", { purchase_id: purchase.id, ...itemRow(what, bought) });
    if (!purchase.off_stock && !what.isService) stockIn(tx, item_id, what, bought);
    return { ...described(what, bought.qty), ...purchase.note };
  },

  async "item.edit"(tx, p) {
    const item = await tx.get("purchase_items", p.item_id),
      bought = amounts(p),
      { qty } = bought;
    const { off_stock, note } = await saveHeader(tx, { ...p, purchase_id: item.purchase_id }),
      isStocked = !off_stock;
    const isYarn = p.kind === "yarn";
    const same = isYarn ? p.yarn_id && p.yarn_id === item.yarn_id : p.material_id && p.material_id === item.material_id;
    if (same) {
      const name = await (isYarn ? editYarn : editMaterial)(tx, item, p, bought, isStocked);
      tx.update("purchase_items", item, { ...bought, skein_g: isYarn ? int(p.skein_g, 1, MAX_SKEIN_G) : null });
      return { name, kind: p.kind, qty, ...note };
    }
    // Выбрали другой товар: старый приход убираем целиком, новый записываем.
    const what = await product(tx, p),
      old = await productOf(tx, item);
    if (isStocked && !old.isService) await stockOut(tx, item);
    tx.update("purchase_items", item, itemRow(what, bought));
    if (isStocked && !what.isService) stockIn(tx, item.id, what, bought);
    // Ввели заново тот же самый товар: он остался в закупке.
    if (what.yarn_id !== item.yarn_id || what.material_id !== item.material_id) await dropOrphan(tx, item);
    return { ...described(what, qty), ...note };
  },

  async "item.remove"(tx, p) {
    const item = await tx.get("purchase_items", p.item_id),
      what = await productOf(tx, item),
      { off_stock } = await tx.get("purchases", item.purchase_id);
    if (!off_stock && !what.isService) await stockOut(tx, item);
    await tx.remove("purchase_items", item.id);
    await dropOrphan(tx, item);
    const others = "SELECT 1 FROM purchase_items WHERE purchase_id = ? AND id <> ?";
    if (!(await tx.exists(others, item.purchase_id, item.id))) await tx.remove("purchases", item.purchase_id);
    return described(what, item.qty);
  },

  /** Дата, магазин и комментарий закупки. */
  async "purchase.edit"(tx, p) {
    await tx.get("purchases", p.purchase_id);
    const { note } = await saveHeader(tx, p);
    return { date: p.date, ...note };
  },
} satisfies ActionGroup;
