// Клей-основа: каждая банка отдельно, как моток. Сумма остатков в банках всегда равна остатку материала в moves.
import type { GlueCan } from "../shared/types";
import { weigh } from "../shared/glue";
import { must } from "./errors";
import { bad, type Input, int, uniqueList } from "./input";
import { consume, moveOut, type Remainder, remainder } from "./stock";
import type { Tx } from "./tx";

const MAX_CANS_AT_ONCE = 100;
const MAX_WEIGHT_G = 200_000;

/** Банку ещё не взвешивали и ничего из неё не списывали. */
export const untouchedCan = (c: GlueCan) => c.tare_g === null && c.left_g === c.full_g;

export async function cansOf(tx: Tx, itemId: string): Promise<GlueCan[]> {
  const { results } = await tx.db
    .prepare("SELECT * FROM glue_cans WHERE item_id = ? ORDER BY rowid")
    .bind(itemId)
    .all<GlueCan>();
  return results;
}

export const addCan = (tx: Tx, item_id: string, material_id: string, full_g: number) =>
  tx.insert("glue_cans", { item_id, material_id, full_g, left_g: full_g, tare_g: null });

/** Проклейка: расход каждой банки это вес до минус вес после.
 *  Если до проклейки банка весила не столько, сколько в прошлый раз, разница поправляет остаток, а не расход полотна. */
export async function spendGlue(tx: Tx, list: unknown, canvas_id: string): Promise<number> {
  const items = uniqueList(list, MAX_CANS_AT_ONCE) as Input[];
  if (new Set(items.map((i) => i.can_id)).size !== items.length) bad();
  const stock = new Map<string, Remainder>();
  let total = 0;
  for (const item of items) {
    const can = await tx.get("glue_cans", item.can_id);
    must(can.left_g, "not_enough");
    const after = item.finished === true ? null : int(item.after_g, 1, MAX_WEIGHT_G),
      result = weigh(can, int(item.before_g, 1, MAX_WEIGHT_G), after);
    must(result.error === undefined, result.error!);
    const { tare, fix, used, left } = result,
      rest = stock.get(can.material_id) ?? (await remainder(tx, can.material_id));
    stock.set(can.material_id, rest);
    if (fix) moveOut(tx, rest, -fix);
    moveOut(tx, rest, used, { canvas_id });
    tx.update("glue_cans", can, { tare_g: tare, left_g: left });
    total += used;
  }
  return total;
}

/** Ручное списание граммов из банок одного клея по порядку: первая целиком, потом следующая. */
export async function writeOffGlue(tx: Tx, canIds: unknown[], qty: number): Promise<string> {
  let rest = qty,
    material_id = "";
  for (const id of canIds) {
    if (!rest) break;
    const can = await tx.get("glue_cans", id);
    if (material_id && can.material_id !== material_id) bad();
    material_id = can.material_id;
    const grams = Math.min(rest, can.left_g);
    tx.update("glue_cans", can, { left_g: can.left_g - grams });
    rest -= grams;
  }
  must(!rest, "not_enough");
  await consume(tx, "glue", material_id, qty);
  return (await tx.get("materials", material_id)).name;
}
