import { isEntered, isMade, USAGE_KINDS } from "../../shared/domain";
import type { RugRow } from "../../shared/types";
import { priceLine, type UsageLine } from "../../shared/usage";
import { must } from "../errors";
import { bad, date, type Input, int, optionalInt, uniqueRecords } from "../input";
import type { Tx } from "../tx";
import { hasRugYarnOut } from "../workshop";
import type { ActionGroup } from "./types";

const MAX_YARNS = 100;

/** Ковёр, которому можно указать расход: доделан, а пряжу на него в приложении не списывали. */
async function ownRug(tx: Tx, id: unknown): Promise<RugRow> {
  const rug = await tx.get("rugs", id);
  must(isMade(rug), "wrong_stage");
  must(!(await tx.exists("SELECT 1 FROM yarn_usage WHERE rug_id = ?", rug.id)), "usage_recorded");
  must(!(await hasRugYarnOut(tx, rug)), "rug_has_yarn");
  return rug;
}

async function linesInput(tx: Tx, rug: RugRow, p: Input): Promise<UsageLine[]> {
  const lines: UsageLine[] = [];
  if (p.yarns !== undefined)
    for (const x of uniqueRecords(p.yarns, MAX_YARNS, (y) => y.yarn_id))
      lines.push({ yarn_id: (await tx.get("yarns", x.yarn_id)).id, kind: null, qty: int(x.grams, 1) });
  for (const kind of USAGE_KINDS) {
    const qty = optionalInt(p[kind], 1);
    if (qty !== null) lines.push({ yarn_id: null, kind, qty });
  }
  // У ковра с рамы ткань и палочки списывают, когда её приклеивают.
  return lines.length && (isEntered(rug) || lines.every((x) => x.yarn_id)) ? lines : bad();
}

/** Закупки и товары, по которым считается цена. */
async function goodsOf(tx: Tx) {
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

async function clear(tx: Tx, rug: RugRow) {
  const old = await tx.all("rug_usage", { rug_id: rug.id });
  for (const x of old) await tx.remove("rug_usage", x.id);
  return old.length > 0 || rug.own_cost !== null;
}

/** Расход готового ковра без списания: склад, «Списания» и закупки не меняются. */
export const usageActions = {
  /** Либо own_cost, сумма по памяти, либо пряжа и материалы. Прежнее заменяется целиком.
   *  date: день записи, по нему закрепляется цена новых и исправленных строк. */
  async "usage.save"(tx, p) {
    const rug = await ownRug(tx, p.rug_id),
      own_cost = optionalInt(p.own_cost, 0),
      lines = own_cost === null ? await linesInput(tx, rug, p) : [];
    if (lines.length) {
      const day = date(p.date),
        saved = await tx.all("rug_usage", { rug_id: rug.id }),
        goods = await goodsOf(tx);
      for (const line of lines)
        tx.insert("rug_usage", { rug_id: rug.id, ...line, ...priceLine(goods, saved, line, day) });
    }
    await clear(tx, rug);
    if (own_cost !== rug.own_cost) tx.update("rugs", rug, { own_cost });
    if (own_cost !== null) return { rug: rug.name, own_cost };
    return { rug: rug.name, grams: lines.reduce((n, x) => n + (x.yarn_id ? x.qty : 0), 0) };
  },

  async "usage.remove"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(await clear(tx, rug), "not_found");
    if (rug.own_cost !== null) tx.update("rugs", rug, { own_cost: null });
    return { rug: rug.name };
  },
} satisfies ActionGroup;
