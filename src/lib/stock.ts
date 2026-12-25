// Вопросы к данным, которые задают разные экраны.
import { isNewCan } from "../../shared/glue";
import { yarnName } from "../../shared/yarn";
import { isOnFrame, type Kind, KINDS, type MaterialKind, type RugStep, stepOf, UNIT } from "../../shared/domain";
import type { Canvas, Frame, GlueCan, Material, Minimum, Rug, Skein, State, Yarn } from "../../shared/types";

/** Что расходуется, в порядке пунктов на складе. Инструменты лежат отдельно. */
export const STOCK_KINDS = ["canvas", "yarn", "glue", "spray", "stick", "backing"] as const satisfies Kind[];
/** Что покупают: то же самое и инструменты. */
export const BUY_KINDS = [...STOCK_KINDS, "tool"] as const satisfies Kind[];

/** Пряжа или материал, на который ссылается строка закупки, плана или журнала. */
export function productOf(s: State, link: { yarn_id: string | null; material_id: string | null }) {
  const yarn = s.yarns.find((y) => y.id === link.yarn_id);
  if (yarn) return { kind: "yarn" as Kind, name: yarnName(yarn), yarn };
  const material = s.materials.find((m) => m.id === link.material_id)!;
  return { kind: material.kind as Kind, name: material.name, material };
}

/** Закупки, где есть хотя бы один товар вида. Без вида: все. */
export const purchasesWith = (s: State, kind?: Kind) =>
  kind ? s.purchases.filter((p) => p.items.some((i) => productOf(s, i).kind === kind)) : s.purchases;

/** Материалы вида, которые сейчас есть на складе. */
export const inStock = (s: State, kind: MaterialKind) => s.materials.filter((m) => m.kind === kind && m.qty > 0);
export const shelfSkeins = (s: State, yarnId: string) =>
  s.skeins.filter((k) => k.yarn_id === yarnId && k.state === "shelf");
export const isWhole = (k: Skein) => k.weight_g === k.full_g;
/** Яркость цвета для глаза, от 0 до 255: зелёный кажется светлее красного, а синий темнее всех. */
export function brightness(hex: string): number {
  const rgb = parseInt(hex.slice(1), 16);
  return 0.3 * (rgb >> 16) + 0.59 * ((rgb >> 8) & 255) + 0.11 * (rgb & 255);
}
/** Порядок пряжи в шкафу и на главной: от светлых цветов к тёмным. */
export const lightFirst = (yarns: Yarn[]) =>
  [...yarns].sort((a, b) => brightness(b.hex) - brightness(a.hex) || a.color.localeCompare(b.color));
export const totalGrams = (list: Skein[]) => list.reduce((sum, k) => sum + k.weight_g, 0);

/** Новые банки: их ещё не открывали. Одинаковые по весу вместе. */
export const newCanGroups = (cans: GlueCan[]): GlueCan[][] => [
  ...cans
    .filter(isNewCan)
    .reduce((groups, c) => groups.set(c.full_g, [...(groups.get(c.full_g) ?? []), c]), new Map<number, GlueCan[]>())
    .values(),
];
export const openCans = (cans: GlueCan[]) => cans.filter((c) => !isNewCan(c));
/** Остаток материала в единицах плана закупки: клей-основу считаем банками. */
export const materialUnits = (s: State, m: Material) =>
  m.kind === "glue" ? s.glue_cans.filter((c) => c.material_id === m.id).length : m.qty;

export const activeFrames = (s: State) => s.frames.filter((f) => !f.removed);
export const canvasOf = (s: State, frame: Frame): Canvas | undefined =>
  s.canvases.find((c) => c.frame_id === frame.id && isOnFrame(c));
/** Полотно проклеено, но ещё на раме. */
export const isGlued = (rugs: Rug[]) => rugs.some((r) => r.stage === "tufted");
/** Ковры, за которыми ещё числится пряжа. */
export const withYarnOut = (s: State, rugs: Rug[]) => rugs.filter((r) => s.skeins.some((k) => k.rug_id === r.id));
export const rugsOf = (s: State, canvas?: Canvas) => s.rugs.filter((r) => r.canvas_id === canvas?.id);

/** Ковры на этих этапах. По нему считает главная и показывает списки склад. */
export const rugsAt = (s: State, ...steps: RugStep[]) => s.rugs.filter((r) => steps.some((step) => step === stepOf(r)));

/** Название основного этапа: его можно поменять в «Настройках». */
export const stepName = (s: State, step: RugStep) => s.statuses.find((x) => x.id === step)!.name;
/** Свои статусы этапа. */
export const ownStatuses = (s: State, step: RugStep) => s.statuses.filter((x) => x.stage === step && !x.system);

/** Виды материалов у магазина хранятся одной строкой через запятую. */
export const parseKinds = (kinds: string): Kind[] => KINDS.filter((k) => kinds.split(",").includes(k));

/** Строка плана закупки. Начатый моток и начатая банка клея считаются за один, взятые в работу мотки не считаются. */
export function planLine(s: State, rule: Minimum) {
  const { kind, name, yarn, material } = productOf(s, rule);
  const have = yarn ? shelfSkeins(s, yarn.id).length : materialUnits(s, material!);
  // Без своего количества советуем столько целых единиц, чтобы остаток стал выше минимума.
  const wholeUnits = Math.floor((rule.min_qty - have) / UNIT[kind]) + 1;
  return {
    rule,
    kind,
    name,
    yarn,
    have,
    low: have <= rule.min_qty,
    order: rule.order_qty ?? wholeUnits * UNIT[kind],
  };
}
export type PlanLine = ReturnType<typeof planLine>;
