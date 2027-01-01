// Пересчёт: человек посмотрел, сколько есть на самом деле. Недостача это расход, излишек приходит по средней цене закупок.
import { glueIn, isNewCan } from "../shared/glue";
import { foundCost } from "../shared/prices";
import type { MaterialRow } from "../shared/types";
import { yarnName } from "../shared/yarn";
import { must } from "./errors";
import { addCan } from "./glue";
import { bad, type Input, int, uniqueRecords } from "./input";
import {
  addSkein,
  giveBackUsage,
  goodsOf,
  moveIn,
  moveOut,
  type Remainder,
  remainder,
  useYarn,
  yarnCost,
} from "./stock";
import type { Tx } from "./tx";

const MAX_UNITS = 500;
const MAX_UNIT_G = 50_000;

/** Моток или банка на складе. */
type Unit = { id: string; full_g: number; left_g: number; isWhole: boolean };
/** cost: во сколько оценили найденное. Нет, если ничего не нашли или закупок не было. */
type Recounted = { name: string; kind: string; from: number; to: number; cost?: number };

/** Список записей, который может быть пустым. */
const records = (v: unknown, key: (x: Input) => unknown) =>
  Array.isArray(v) && !v.length ? [] : uniqueRecords(v, MAX_UNITS, key);

/** Сверяет мотки или банки с тем, что насчитал человек.
 *  p.whole: сколько нетронутых каждого веса, p.open: вес каждого начатого, p.added: вес начатых, которых не было в учёте.
 *  was: что человек видел в окне. Если на складе уже другое, поверх не записываем. */
function compare(units: Unit[], p: Input, openLeft: (x: Input, id: string) => number, defaultFull: number) {
  const left = new Map<string, number>(),
    added: { full_g: number; left_g: number }[] = [],
    missing: Unit[] = [];
  let seen = 0;
  for (const x of records(p.whole, (y) => y.full_g)) {
    const full_g = int(x.full_g, 1, MAX_UNIT_G),
      now = int(x.now, 0, MAX_UNITS),
      mine = units.filter((u) => u.isWhole && u.full_g === full_g);
    must(mine.length === x.was, "stock_changed");
    seen += mine.length;
    missing.push(...mine.slice(now));
    for (let i = mine.length; i < now; i++) added.push({ full_g, left_g: full_g });
  }
  for (const x of records(p.open, (y) => y.id)) {
    const unit = units.find((u) => u.id === x.id && !u.isWhole);
    must(unit?.left_g === x.was, "stock_changed");
    left.set(unit!.id, openLeft(x, unit!.id));
    seen++;
  }
  must(seen === units.length, "stock_changed");
  // Нетронутых стало меньше, а начатых больше: это тот же моток, просто его открыли. Сначала самые тяжёлые остатки.
  const started = Array.isArray(p.added) ? p.added.slice(0, MAX_UNITS).map((g) => int(g, 1, MAX_UNIT_G)) : [];
  for (const g of started.sort((a, b) => b - a)) {
    const i = missing.findIndex((u) => u.full_g >= g);
    if (i >= 0) left.set(missing.splice(i, 1)[0].id, g);
    else {
      must(g <= defaultFull, "unit_too_heavy");
      added.push({ full_g: defaultFull, left_g: g });
    }
  }
  for (const u of missing) left.set(u.id, 0);
  const changed = units.filter((u) => left.has(u.id) && left.get(u.id) !== u.left_g);
  if (!changed.length && !added.length) bad();
  const from = units.reduce((sum, u) => sum + u.left_g, 0),
    to = units.reduce((sum, u) => sum + (left.get(u.id) ?? u.left_g), 0) + added.reduce((sum, u) => sum + u.left_g, 0);
  return { changed: changed.map((u) => ({ id: u.id, left_g: left.get(u.id)! })), added, from, to };
}

export async function recountYarn(tx: Tx, p: Input): Promise<Recounted> {
  const yarn = await tx.get("yarns", p.yarn_id);
  const skeins = await tx.all("skeins", { yarn_id: yarn.id, state: "shelf" });
  const units = skeins.map((s) => ({ ...s, left_g: s.weight_g, isWhole: s.weight_g === s.full_g }));
  const { changed, added, from, to } = compare(units, p, (x) => int(x.now, 0), yarn.skein_g);
  for (const { id, left_g } of changed) {
    const s = skeins.find((k) => k.id === id)!;
    // Стало больше: прежние ручные списания этого мотка уменьшаются, иначе остаток с расходом превысит целый моток.
    if (left_g < s.weight_g) useYarn(tx, s, s.weight_g - left_g, null);
    else await giveBackUsage(tx, s, left_g - s.weight_g);
    tx.update("skeins", s, { weight_g: left_g, state: left_g ? "shelf" : "used" });
  }
  let cost = 0;
  const goods = await goodsOf(tx);
  for (const { full_g, left_g } of added) {
    const full = foundCost(goods, { yarn }, full_g) ?? 0;
    addSkein(tx, null, yarn.id, full_g, left_g, full);
    cost += yarnCost(full, left_g, full_g);
  }
  return { name: yarnName(yarn), kind: "yarn", from, to, ...(cost && { cost }) };
}

/** Приводит остаток к числу to. Отдаёт, во сколько оценили найденное. */
async function settleRest(tx: Tx, material: MaterialRow, rest: Remainder, to: number) {
  const extra = to - rest.qty;
  if (extra < 0) moveOut(tx, rest, -extra);
  if (extra <= 0) return {};
  const cost = foundCost(await goodsOf(tx), { material }, extra) ?? 0;
  moveIn(tx, rest, extra, cost);
  return cost ? { cost } : {};
}

export async function recountMaterial(tx: Tx, p: Input): Promise<Recounted> {
  const material = await tx.get("materials", p.material_id),
    { id, kind, name } = material,
    rest = await remainder(tx, id);
  if (material.service) bad();
  if (kind === "glue") {
    const { from, to } = await recountCans(tx, id, p);
    return { name, kind, from, to, ...(await settleRest(tx, material, rest, rest.qty + to - from)) };
  }
  const from = rest.qty,
    to = int(p.now, 0);
  must(p.was === from, "stock_changed");
  if (from === to) bad();
  return { name, kind, from, to, ...(await settleRest(tx, material, rest, to)) };
}

async function recountCans(tx: Tx, material_id: string, p: Input) {
  const cans = await tx.all("glue_cans", { material_id });
  const units = cans.filter((c) => c.left_g).map((c) => ({ ...c, isWhole: isNewCan(c) }));
  const canLeft = (x: Input, id: string) => {
    const can = cans.find((c) => c.id === id)!,
      now = int(x.now, 0),
      { error, net } = glueIn(can, now);
    must(!error, error!);
    return net;
  };
  const { changed, added, from, to } = compare(units, p, canLeft, cans.at(-1)?.full_g ?? 0);
  for (const { id, left_g } of changed)
    tx.update(
      "glue_cans",
      cans.find((c) => c.id === id)!,
      { left_g },
    );
  for (const { full_g, left_g } of added) addCan(tx, null, material_id, full_g, left_g);
  return { from, to };
}
