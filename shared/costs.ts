// Себестоимость ковра с рамы. Пряжа, ткань и палочки свои, а полотно, клей и спрей общие: их делим по площади ковров.
import { isGone, type RugKind, USAGE_KINDS } from "./domain";
import { kindFinder } from "./kinds";
import { fullSum, normCost } from "./norms";
import { sumOf } from "./sum";
import type { Rug, RugRow, State } from "./types";

type Records = Pick<State, "rugs" | "canvases" | "writeoffs" | "materials" | "purchases" | "rug_norms">;
type Sized = Pick<RugRow, "area_cm2" | "width_cm" | "length_cm">;

/** Площадь по макету, а без него прямоугольник по габаритам. */
export const rugArea = (rug: Sized) => rug.area_cm2 ?? rug.width_cm! * rug.length_cm!;

/** Делит целое по площади. Сумма частей всегда равна целому: округляем не части, а границы между ними. */
export function splitByArea(total: number, areas: number[]): number[] {
  const all = sumOf(areas, (x) => x);
  let passed = 0,
    given = 0;
  return areas.map((area) => {
    passed += area;
    const part = Math.round((total * passed) / all) - given;
    given += part;
    return part;
  });
}

/** Доля ковра в общем на полотне. Испорченные ковры остаются в счёте: их часть на другие не ложится. */
function shareOf(s: Pick<State, "rugs">, rug: Rug) {
  const mates = s.rugs.filter((r) => r.canvas_id === rug.canvas_id),
    areas = mates.map(rugArea),
    i = mates.findIndex((r) => r.id === rug.id);
  return {
    part: (total: number) => splitByArea(total, areas)[i],
    /** Площадь хотя бы одного ковра взята по габаритам. Один ковёр получает всё, для него это неважно. */
    isApprox: mates.length > 1 && mates.some((r) => r.area_cm2 === null),
  };
}

/** qty: сколько ушло в единицах склада, null: по норме или даром. isApprox: не точный расход, а оценка. */
type CostLine = { kind: RugKind; qty: number | null; cost: number; isApprox: boolean };
/** Сколько материала списали со склада. null: не списывали. */
function spentOn(s: Records, kind: RugKind, isOurs: (w: State["writeoffs"][number]) => boolean) {
  const kindOf = kindFinder(s.materials),
    list = s.writeoffs.filter((w) => isOurs(w) && kindOf(w) === kind);
  return list.length ? { qty: sumOf(list, (w) => w.qty), cost: sumOf(list, (w) => w.cost) } : null;
}
/** Ткань и палочки, списанные на ковёр со склада. На ковёр без рамы другого списать нельзя. */
export const takenFor = (s: Records, rug: Rug): CostLine[] =>
  USAGE_KINDS.flatMap((kind) => {
    const used = spentOn(s, kind, (w) => w.rug_id === rug.id);
    return used ? [{ kind, ...used, isApprox: false }] : [];
  });

/** Из чего сложилась стоимость. missing: чего в ней ещё нет. null: ковёр внесли без полотна. */
export function costOfRug(s: Records, rug: Rug): { lines: CostLine[]; missing: RugKind[] } | null {
  const canvas = s.canvases.find((c) => c.id === rug.canvas_id);
  if (!canvas) return null;
  const share = shareOf(s, rug),
    lines: CostLine[] = [],
    missing: RugKind[] = [];
  const own = (kind: RugKind) => {
    const used = spentOn(s, kind, (w) => w.rug_id === rug.id);
    if (used) lines.push({ kind, ...used, isApprox: false });
    return !!used;
  };
  /** norm: стоимость по норме, если расход не записан. */
  const common = (kind: RugKind, norm: number | null) => {
    const used = spentOn(s, kind, (w) => w.canvas_id === canvas.id);
    if (used) lines.push({ kind, qty: share.part(used.qty), cost: share.part(used.cost), isApprox: share.isApprox });
    else if (norm !== null) lines.push({ kind, qty: null, cost: share.part(norm), isApprox: true });
    else missing.push(kind);
  };

  common("canvas", null);
  if (!own("yarn")) missing.push("yarn");
  common("glue", canvas.glue_cost);
  // Банку спрея списывают вручную и без номера полотна, поэтому здесь всегда норма: пока полотно на раме, по нынешней цене.
  common("spray", canvas.spray_cost ?? normCost(s, "spray"));
  if (!rug.has_backing && !isGone(rug)) missing.push("backing");
  own("stick");
  // Обрезок ткани бесплатный.
  if (!own("backing") && rug.scrap_backing) lines.push({ kind: "backing", qty: null, cost: 0, isApprox: false });
  return { lines, missing };
}

export type RugCosts = Records & Pick<State, "rug_usage">;
/** Ковёр без рамы: общего с другими у него нет, и посчитать его нельзя. */
const NEVER_COUNTED: RugKind[] = ["canvas", "glue", "spray"];
/** Все материалы ковра одной суммой, откуда бы их ни взяли: по памяти, по указанному расходу или с рамы.
 *  total: null, если нет цены хотя бы у одной строки расхода. Весь ответ null: про материалы ничего не известно. */
export function materialsOf(
  s: RugCosts,
  rug: Rug,
): { total: number | null; missing: RugKind[]; isApprox: boolean; isMemory: boolean } | null {
  if (rug.own_cost !== null) return { total: rug.own_cost, missing: [], isApprox: true, isMemory: true };
  const usage = s.rug_usage.filter((x) => x.rug_id === rug.id),
    own = fullSum(usage.map((x) => x.cost)),
    hasYarn = usage.some((x) => x.yarn_id),
    made = costOfRug(s, rug);
  if (made)
    return {
      total: fullSum([sumOf(made.lines, (x) => x.cost), own]),
      missing: made.missing.filter((kind) => !(hasYarn && kind === "yarn")),
      isApprox: made.lines.some((x) => x.isApprox),
      isMemory: false,
    };
  if (!usage.length) return null;
  const needsBacking = !rug.has_backing && !isGone(rug) && !usage.some((x) => x.kind === "backing");
  return {
    total: fullSum([own, sumOf(takenFor(s, rug), (x) => x.cost)]),
    missing: [...(hasYarn ? [] : ["yarn" as const]), ...NEVER_COUNTED, ...(needsBacking ? ["backing" as const] : [])],
    isApprox: false,
    isMemory: false,
  };
}
