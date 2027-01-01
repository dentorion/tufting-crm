// Рапорт по материалам: сколько купили и израсходовали за период и сколько в среднем ушло на ковёр.
import { costOfRug, rugArea } from "./costs";
import { isEntered, isMade, KINDS, type Kind, RUG_KINDS } from "./domain";
import { kindFinder } from "./kinds";
import { amountOf } from "./prices";
import { itemsTotal } from "./purchases";
import { sumOf } from "./sum";
import type { PurchaseItem, Rug, State, WriteOff, Yarn } from "./types";
import { sameModel } from "./yarn";

type Records = Pick<State, "purchases" | "materials" | "yarns" | "writeoffs" | "rugs" | "canvases" | "rug_norms">;
type Link = { yarn_id: string | null; material_id: string | null };
/** Какие записи берём. dayOf: день списания в поясе человека, его здесь не знаем. */
export type Choice = { isIn: (day: string) => boolean; dayOf: (w: WriteOff) => string };

/** units: мотки, банки и единицы склада, amount: граммы пряжи и клея, остальное в единицах склада. Деньги в грошах. */
export type Flow = { bought: { units: number; amount: number; total: number }; used: { amount: number; cost: number } };

const spent = (list: WriteOff[]) => ({
  amount: sumOf(list, (w) => w.qty),
  cost: sumOf(list, (w) => w.cost),
});
/** things: без обслуживания, у него есть только сумма. */
const bought = (items: PurchaseItem[], things: PurchaseItem[]) => ({
  units: sumOf(things, (i) => i.qty),
  amount: amountOf(things),
  total: itemsTotal(items),
});

/** Закупки и расход за период. Купленное «только для учёта» тоже куплено. */
function flowOf(s: Records, { isIn, dayOf }: Choice) {
  const items = s.purchases.filter((p) => isIn(p.bought_on)).flatMap((p) => p.items),
    writeoffs = s.writeoffs.filter((w) => isIn(dayOf(w))),
    services = new Set(s.materials.filter((m) => m.service).map((m) => m.id));
  return (isOurs: (x: Link) => boolean): Flow => {
    const ours = items.filter(isOurs);
    return {
      bought: bought(
        ours,
        ours.filter((i) => !services.has(i.material_id ?? "")),
      ),
      used: spent(writeoffs.filter(isOurs)),
    };
  };
}
const isEmpty = ({ bought, used }: Flow) => !bought.units && !bought.total && !used.amount;

/** По видам материалов, без тех, что не покупали и не расходовали. */
export function materialFlows(s: Records, choice: Choice): (Flow & { kind: Kind })[] {
  const flow = flowOf(s, choice),
    kindOf = kindFinder(s.materials);
  return KINDS.map((kind) => ({ kind, ...flow((x) => kindOf(x) === kind) })).filter((x) => !isEmpty(x));
}

/** Пряжа по моделям, все цвета вместе. Сначала те, на которые ушло больше денег. */
export function yarnFlows(s: Records, choice: Choice): (Flow & { yarn: Yarn })[] {
  const flow = flowOf(s, choice),
    models = s.yarns.filter((y, i) => s.yarns.findIndex((x) => sameModel(x, y)) === i);
  return models
    .map((yarn) => {
      const ids = new Set(s.yarns.filter((y) => sameModel(y, yarn)).map((y) => y.id));
      return { yarn, ...flow((x) => x.yarn_id !== null && ids.has(x.yarn_id)) };
    })
    .filter((x) => !isEmpty(x))
    .sort((a, b) => b.bought.total - a.bought.total || b.used.cost - a.used.cost);
}

/** Общие на всё полотно. Спрей списывают банкой, без номера полотна. */
const CANVAS_SPENDS = ["canvas", "glue", "spray"] as const satisfies Kind[];

/** Средний расход на ковёр. Только законченные в периоде ковры с рамы, на которые списана пряжа. null: таких нет.
 *  finishedOn: день, когда ковёр отметили готовым. */
export function perRug(s: Records, { isIn, dayOf }: Choice, finishedOn: (rug: Rug) => string | null) {
  const withYarn = new Set(s.writeoffs.filter((w) => w.yarn_id).map((w) => w.rug_id));
  const rugs = s.rugs.filter((r) => !isEntered(r) && isMade(r) && withYarn.has(r.id) && isIn(finishedOn(r) ?? ""));
  if (!rugs.length) return null;
  const canvases = new Set(rugs.map((r) => r.canvas_id)),
    kindOf = kindFinder(s.materials);
  const average = (kind: Kind, list: WriteOff[], n: number) => {
    const { amount, cost } = spent(list.filter((w) => kindOf(w) === kind));
    return { kind, amount: Math.round(amount / n), cost: Math.round(cost / n) };
  };
  // Вес клея могли не записать: такое полотно занизило бы среднее.
  const weighed = (list: WriteOff[]) =>
    new Set(list.filter((w) => kindOf(w) === "glue").map((w) => w.canvas_id)).size || 1;
  // Полотно, клей и спрей здесь доли по площади, как в себестоимости ковра.
  const lines = rugs.flatMap((r) => costOfRug(s, r)?.lines ?? []);
  const ofCanvases = s.writeoffs.filter((w) =>
    w.canvas_id ? canvases.has(w.canvas_id) : isEmptySpray(w) && isIn(dayOf(w)),
  );
  return {
    rugs: rugs.length,
    canvases: canvases.size,
    /** Средняя площадь ковра, см². */
    area: Math.round(sumOf(rugs, rugArea) / rugs.length),
    /** amount: null, если расход взят по норме: сколько ушло, не знаем. */
    onRug: RUG_KINDS.map((kind) => {
      const ofKind = lines.filter((x) => x.kind === kind),
        known = ofKind.every((x) => x.qty !== null);
      return {
        kind,
        amount: known ? Math.round(sumOf(ofKind, (x) => x.qty!) / rugs.length) : null,
        cost: Math.round(sumOf(ofKind, (x) => x.cost) / rugs.length),
      };
    }).filter((x) => x.amount || x.cost),
    onCanvas: CANVAS_SPENDS.map((kind) =>
      average(kind, ofCanvases, kind === "glue" ? weighed(ofCanvases) : canvases.size),
    ).filter((x) => x.amount > 0),
  };
}
const isEmptySpray = (w: WriteOff) => w.type === "spray.empty";
