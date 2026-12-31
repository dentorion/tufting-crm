// Рапорт по складу: сколько стоит остаток, на сколько ковров его хватит и из чего он сложился за период.
import { RUG_KINDS, type RugKind } from "./domain";
import { sumOf } from "./sum";
import type { State, WriteOff, Yarn } from "./types";
import { sameModel } from "./yarn";

/** Стоимость остатков в грошах. Инструменты отдельно: они не расходуются. Пряжа у ковров тоже ещё на складе. */
export const stockValue = ({ skeins, materials }: Pick<State, "skeins" | "materials">) => ({
  materials:
    sumOf(skeins, (k) => k.value) +
    sumOf(
      materials.filter((m) => m.kind !== "tool"),
      (m) => m.value,
    ),
  tools: sumOf(
    materials.filter((m) => m.kind === "tool"),
    (m) => m.value,
  ),
});

/** Остаток вида в единицах склада, пряжа и клей в граммах. taken: сколько пряжи из него уже у ковров.
 *  rugs: на сколько новых ковров хватит по норме. null: нормы нет, Infinity: на ковёр этот материал не идёт. */
export type Supply = { kind: RugKind; amount: number; taken: number; value: number; rugs: number | null };

export function supplies(s: Pick<State, "skeins" | "materials" | "rug_norms">): Supply[] {
  return RUG_KINDS.map((kind) => {
    const isYarn = kind === "yarn",
      stock = s.materials.filter((m) => m.kind === kind),
      amount = isYarn ? sumOf(s.skeins, (k) => k.weight_g) : sumOf(stock, (m) => m.qty),
      taken = isYarn
        ? sumOf(
            s.skeins.filter((k) => k.state === "rug"),
            (k) => k.weight_g,
          )
        : 0,
      norm = s.rug_norms.find((n) => n.id === kind)?.qty;
    return {
      ...{ kind, amount, taken },
      value: isYarn ? sumOf(s.skeins, (k) => k.value) : sumOf(stock, (m) => m.value),
      rugs: norm === undefined ? null : norm === 0 ? Infinity : Math.floor((amount - taken) / norm),
    };
  });
}

/** На сколько ковров хватит всего вместе и что закончится первым. null: ни у одного материала нет нормы. */
export function enoughFor(list: Supply[]): { rugs: number; first: RugKind[] } | null {
  const counted = list.flatMap(({ kind, rugs }) => (rugs === null || rugs === Infinity ? [] : [{ kind, rugs }]));
  if (!counted.length) return null;
  const rugs = Math.min(...counted.map((x) => x.rugs));
  return { rugs, first: counted.filter((x) => x.rugs === rugs).map((x) => x.kind) };
}

type Leftover = { grams: number; value: number };
/** Остаток пряжи по моделям, внутри по цветам. Сначала то, чего больше. */
export function yarnLeft(
  s: Pick<State, "skeins" | "yarns">,
): (Leftover & { yarn: Yarn; colors: (Leftover & { yarn: Yarn; skeins: number })[] })[] {
  const colors = s.yarns
    .map((yarn) => {
      const mine = s.skeins.filter((k) => k.yarn_id === yarn.id);
      return { yarn, skeins: mine.length, grams: sumOf(mine, (k) => k.weight_g), value: sumOf(mine, (k) => k.value) };
    })
    .filter((x) => x.skeins)
    .sort((a, b) => b.grams - a.grams);
  return colors
    .filter((x, i) => colors.findIndex((y) => sameModel(x.yarn, y.yarn)) === i)
    .map(({ yarn }) => {
      const own = colors.filter((x) => sameModel(x.yarn, yarn));
      return { yarn, colors: own, grams: sumOf(own, (x) => x.grams), value: sumOf(own, (x) => x.value) };
    })
    .sort((a, b) => b.grams - a.grams);
}

type Records = Pick<State, "purchases" | "materials" | "skeins" | "writeoffs" | "found">;
/** from и to: первый и последний день, пусто значит «без границы». dayOf: день записи в поясе человека. */
type Span = {
  from: string;
  to: string;
  today: string;
  dayOf: (record: Pick<WriteOff, "date" | "at">) => string;
};

/** Куда отнести списание. Всё, что ушло не вручную и не пересчётом, ушло в работу. */
const spentOn = ({ type }: WriteOff) =>
  type === "stock.writeoff"
    ? "other"
    : type === "stock.recount" || type === "skein.adjust"
      ? "recount"
      : ("work" as const);

/** Движение материалов в грошах, без инструментов: start + arrived + work + other + recount + rounding = end.
 *  rounding: доли гроша, накопленные при делении цены мотка. Есть только там, где период доходит до сегодня.
 *  uncounted: закупки только для учёта цен, на склад они не пришли. */
export function movement(s: Records, { from, to, today, dayOf }: Span) {
  const tools = new Set(s.materials.filter((m) => m.kind === "tool").map((m) => m.id));
  const isOurs = (x: { material_id: string | null }) => !tools.has(x.material_id ?? "");
  const arrivals = s.purchases.map((p) => ({
    day: p.bought_on,
    isStocked: !p.off_stock,
    cost: sumOf(p.items.filter(isOurs), (i) => i.total),
  }));
  const changes = [
    ...arrivals.filter((x) => x.isStocked).map(({ day, cost }) => ({ day, cost, line: "arrived" as const })),
    ...s.found.map((x) => ({ day: dayOf({ at: x.at, date: null }), cost: x.cost, line: "recount" as const })),
    ...s.writeoffs.filter(isOurs).map((w) => ({ day: dayOf(w), cost: 0 - w.cost, line: spentOn(w) })),
  ];
  const isCurrent = !to || to >= today,
    isIn = (day: string) => day >= from && (isCurrent || day <= to);
  const total = (line: (typeof changes)[number]["line"]) =>
    sumOf(
      changes.filter((x) => x.line === line && isIn(x.day)),
      (x) => x.cost,
    );
  const start = sumOf(
      changes.filter((x) => x.day < from),
      (x) => x.cost,
    ),
    lines = { arrived: total("arrived"), work: total("work"), other: total("other"), recount: total("recount") },
    counted = start + lines.arrived + lines.work + lines.other + lines.recount,
    end = isCurrent ? stockValue(s).materials : counted;
  return {
    ...{ start, ...lines, rounding: end - counted, end },
    uncounted: sumOf(
      arrivals.filter((x) => !x.isStocked && isIn(x.day)),
      (x) => x.cost,
    ),
  };
}

/** Материалов на складе нет совсем. */
export const isEmptyStock = (list: Supply[]) => list.every((x) => !x.amount);
