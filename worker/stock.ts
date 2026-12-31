// Правила склада: приход, расход и себестоимость. Действия меняют остатки только через эти функции.
import type { MaterialKind } from "../shared/domain";
import { isNewCan } from "../shared/glue";
import type { Move, PurchaseItem, SkeinRow } from "../shared/types";
import { must } from "./errors";
import { bad } from "./input";
import type { Tx } from "./tx";

/** Списывает материал по средней цене остатка. link — на что ушло: полотно или ковёр. */
export async function consume(tx: Tx, kind: MaterialKind, materialId: unknown, qty: number, link: Link = {}) {
  const m = await tx.get("materials", materialId);
  if (m.kind !== kind) bad();
  moveOut(tx, await remainder(tx, m.id), qty, link);
}

type Link = Partial<Pick<Move, "canvas_id" | "rug_id">>;
/** Остаток материала и его стоимость. */
export type Remainder = { id: string; qty: number; cost: number };
export async function remainder(tx: Tx, id: string): Promise<Remainder> {
  const sum = await tx.db
    .prepare("SELECT COALESCE(SUM(qty),0) AS qty, COALESCE(SUM(cost),0) AS cost FROM moves WHERE material_id = ?")
    .bind(id)
    .first<{ qty: number; cost: number }>();
  return { id, qty: sum!.qty, cost: sum!.cost };
}

/** Приход найденного сверх учёта. */
export function moveIn(tx: Tx, rest: Remainder, qty: number, cost: number) {
  tx.insert("moves", { material_id: rest.id, qty, cost, seq: tx.seq });
  rest.qty += qty;
  rest.cost += cost;
}

/** Расход по средней цене остатка. Отрицательное количество это поправка веса банки при проклейке, бесплатно.
 *  Сам уменьшает rest, поэтому в одном действии можно списать один материал несколько раз. */
export function moveOut(tx: Tx, rest: Remainder, qty: number, link: Link = {}) {
  must(rest.qty >= qty, "not_enough");
  const cost = qty > 0 ? Math.round((rest.cost * qty) / rest.qty) : 0;
  tx.insert("moves", { material_id: rest.id, qty: -qty, cost: 0 - cost, seq: tx.seq, ...link });
  rest.qty -= qty;
  rest.cost -= cost;
}

/** Часть цены мотка, которая приходится на граммы. */
export const yarnCost = (skeinCost: number, grams: number, full_g: number) => Math.round((skeinCost * grams) / full_g);

/** Записывает расход пряжи с мотка. Вес самого мотка меняет тот, кто вызвал. */
export const useYarn = (tx: Tx, s: SkeinRow, grams: number, rug_id: string | null) =>
  tx.insert("yarn_usage", { skein_id: s.id, rug_id, grams, cost: yarnCost(s.cost, grams, s.full_g), seq: tx.seq });

/** Моток весит на grams больше, чем записано: уменьшает прежние ручные списания, начиная с последнего.
 *  Расход на ковры не трогает, поэтому вес вместе с ним не может стать больше целого мотка. */
export async function giveBackUsage(tx: Tx, s: SkeinRow, grams: number) {
  const usage = await tx.all("yarn_usage", { skein_id: s.id });
  const onRugs = usage.filter((u) => u.rug_id).reduce((sum, u) => sum + u.grams, 0);
  must(s.weight_g + grams + onRugs <= s.full_g, "weight_over");
  let rest = grams;
  for (const u of usage.filter((x) => !x.rug_id).reverse()) {
    const back = Math.min(rest, u.grams),
      left = u.grams - back;
    if (!left) await tx.remove("yarn_usage", u.id);
    else if (back) tx.update("yarn_usage", u, { grams: left, cost: yarnCost(s.cost, left, s.full_g) });
    rest -= back;
  }
}

export const untouched = (s: SkeinRow) => s.state === "shelf" && s.weight_g === s.full_g;

export const addSkein = (
  tx: Tx,
  item_id: string | null,
  yarn_id: string,
  full_g: number,
  weight_g: number,
  cost: number,
) => tx.insert("skeins", { yarn_id, item_id, full_g, weight_g, cost, state: "shelf", rug_id: null });

/** Делит сумму на n мотков без потери грошей. */
export const share = (total: number, n: number, i: number) => Math.floor(total / n) + (i < total % n ? 1 : 0);

/** Проходит движения по порядку и пересчитывает стоимость расходов после правки прихода. */
export function recost(tx: Tx, moves: Move[]) {
  let qty = 0,
    cost = 0;
  for (const m of moves) {
    let moveCost = m.cost;
    if (m.qty < 0) {
      must(qty >= -m.qty, "item_used");
      moveCost = -Math.round((cost * -m.qty) / qty);
      if (moveCost !== m.cost) tx.update("moves", m, { cost: moveCost });
    }
    qty += m.qty;
    cost += moveCost;
  }
}

/** Полностью убирает приход товара со склада. Нельзя, если что-то из него уже ушло в работу. */
export async function stockOut(tx: Tx, item: PurchaseItem) {
  if (item.yarn_id) {
    const skeins = await tx.all("skeins", { item_id: item.id });
    must(skeins.every(untouched), "item_used");
    for (const s of skeins) await tx.remove("skeins", s.id);
  } else {
    const cans = await tx.all("glue_cans", { item_id: item.id });
    must(cans.every(isNewCan), "item_used");
    for (const c of cans) await tx.remove("glue_cans", c.id);
    const all = await tx.all("moves", { material_id: item.material_id! }),
      mine = all.find((m) => m.item_id === item.id)!;
    await tx.remove("moves", mine.id);
    recost(
      tx,
      all.filter((m) => m !== mine),
    );
  }
}

/** Закупки и товары, по которым считается цена. */
export async function goodsOf(tx: Tx) {
  const [purchases, items, materials, yarns] = await Promise.all([
    tx.all("purchases"),
    tx.all("purchase_items"),
    tx.all("materials"),
    tx.all("yarns"),
  ]);
  return {
    purchases: purchases.map((p) => ({ ...p, items: items.filter((i) => i.purchase_id === p.id) })),
    ...{ materials, yarns },
  };
}
