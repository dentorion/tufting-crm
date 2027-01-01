// Расход, который указали у готового ковра без списания со склада.
import type { UsageKind } from "./domain";
import { usageCost } from "./norms";
import { averagePrice, modelPrice } from "./prices";
import type { Material, Purchase, RugUsage, Yarn } from "./types";

type Goods = { purchases: Purchase[]; materials: Pick<Material, "id" | "kind">[]; yarns: Yarn[] };
export type UsageLine = Pick<RugUsage, "yarn_id" | "kind" | "qty">;
type Price = Pick<RugUsage, "cost" | "priced_on">;

/** К чему относится строка: в базе у пряжи вместо вида её номер. */
export const usageKind = (line: UsageLine): UsageKind | "yarn" => line.kind ?? "yarn";

/** Гроши за одну строку по средней цене закупок до дня to. null: такое ещё не покупали. */
function lineCost(s: Goods, line: UsageLine, to: string): number | null {
  const kind = usageKind(line),
    yarn = s.yarns.find((y) => y.id === line.yarn_id);
  return usageCost(kind, line.qty, yarn ? modelPrice(s, yarn, { to }) : averagePrice(s, kind, { to }));
}

/** Стоимость строки при сохранении: у неизменённой прежняя, у новой и исправленной по цене на день day. */
export function priceLine(s: Goods, saved: (UsageLine & Price)[], line: UsageLine, day: string): Price {
  const same = saved.find((x) => x.yarn_id === line.yarn_id && x.kind === line.kind && x.qty === line.qty);
  if (same && same.cost !== null) return { cost: same.cost, priced_on: same.priced_on };
  const cost = lineCost(s, line, day);
  return { cost, priced_on: cost === null ? null : day };
}

/** Прежний расход ковра и ещё grams этой пряжи: то, что отправляют в usage.save. Остальные строки не меняются. */
export function withMoreYarn(saved: UsageLine[], yarn_id: string, grams: number) {
  const had = saved.find((x) => x.yarn_id === yarn_id)?.qty ?? 0;
  const yarns = saved.flatMap((x) =>
    x.yarn_id && x.yarn_id !== yarn_id ? [{ yarn_id: x.yarn_id, grams: x.qty }] : [],
  );
  const materials = Object.fromEntries(saved.flatMap((x) => (x.kind ? [[x.kind, x.qty]] : [])));
  return { yarns: [...yarns, { yarn_id, grams: had + grams }], ...materials };
}

/** Две строки одной пряжи становятся одной. Без цены одной из них нет и общей. */
export const joinLines = (a: RugUsage, b: RugUsage): Price & Pick<RugUsage, "qty"> => ({
  qty: a.qty + b.qty,
  ...(a.cost === null || b.cost === null
    ? { cost: null, priced_on: null }
    : { cost: a.cost + b.cost, priced_on: a.priced_on! > b.priced_on! ? a.priced_on : b.priced_on }),
});
