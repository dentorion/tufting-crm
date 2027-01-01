// Вопросы к данным, которые задают разные экраны.
import { isNewCan } from "../../shared/glue";
import { compareNames } from "../../shared/names";
import { yarnName, yarnTitle } from "../../shared/yarn";
import {
  type Bought,
  isEntered,
  isOnFrame,
  type Kind,
  KINDS,
  type MaterialKind,
  PLAN_SCRAP_G,
  type RugStep,
  stepOf,
  UNIT,
} from "../../shared/domain";
import type {
  Purchase,
  PurchaseItem,
  Canvas,
  Frame,
  GlueCan,
  Material,
  Minimum,
  Platform,
  Rug,
  Skein,
  State,
  WriteOff,
  Yarn,
} from "../../shared/types";
import { t } from "../i18n";
import { today } from "./format";

/** Пряжа или материал, на который ссылается строка закупки, плана или журнала. */
export function productOf(s: State, link: { yarn_id: string | null; material_id: string | null }) {
  const yarn = s.yarns.find((y) => y.id === link.yarn_id);
  if (yarn) return { kind: "yarn" as Kind, name: yarnName(yarn), yarn };
  const material = s.materials.find((m) => m.id === link.material_id)!;
  return { kind: material.kind as Kind, name: material.name, material };
}

/** Что выбрали в закупке: вид товара или обслуживание. */
export const boughtAs = (s: State, item: PurchaseItem): Bought => {
  const { kind, material } = productOf(s, item);
  return material?.service ? "service" : kind;
};
/** В закупке есть товар, а не только обслуживание. */
export const hasGoods = (s: State, { items }: Pick<Purchase, "items">) =>
  items.some((i) => boughtAs(s, i) !== "service");

/** Пряжа для выбора: из списка в «Ещё» и та, что из него убрана, но мотки ещё есть.
 *  also: пряжа, о которой уже идёт речь. Она остаётся в выборе, даже если её убрали: иначе окно молча возьмёт другую. */
export const knownYarns = (s: State, ...also: (string | null | undefined)[]) =>
  s.yarns.filter((y) => !y.removed || also.includes(y.id) || s.skeins.some((k) => k.yarn_id === y.id));

/** Известная пряжа или все материалы вида, для выбора из списка. */
export const productsOf = (s: State, kind: Kind): { id: string; name: string }[] =>
  kind === "yarn"
    ? knownYarns(s).map((y) => ({ id: y.id, name: yarnTitle(y) }))
    : s.materials.filter((m) => m.kind === kind && !m.service);

/** Закупки, где есть хотя бы один товар вида. Без вида: все. */
export const purchasesWith = (s: State, kind?: Kind) =>
  kind ? s.purchases.filter((p) => p.items.some((i) => productOf(s, i).kind === kind)) : s.purchases;

/** Материалы вида, которые сейчас есть на складе. */
export const inStock = (s: State, kind: MaterialKind) => s.materials.filter((m) => m.kind === kind && m.qty > 0);
/** Номера пряжи и материалов, которые покупали или расходовали. */
const everHad = (s: State, purchases: Purchase[]) =>
  new Set([...purchases.flatMap((p) => p.items), ...s.writeoffs].map((x) => x.yarn_id ?? x.material_id));
/** Материалы вида, которых сейчас нет. И те, что куплены «не на складе»: их остаток можно внести пересчётом. */
export const outOfStock = (s: State, kind: MaterialKind) => {
  const had = everHad(s, s.purchases);
  return s.materials.filter((m) => m.kind === kind && !m.qty && had.has(m.id));
};
export const shelfSkeins = (s: State, yarnId: string) =>
  s.skeins.filter((k) => k.yarn_id === yarnId && k.state === "shelf");
/** Мотки, которые сейчас числятся за ковром. */
export const skeinsAt = (s: State, rug: Rug) => s.skeins.filter((k) => k.rug_id === rug.id);
export const isWhole = (k: Skein) => k.weight_g === k.full_g;
/** Яркость цвета для глаза, от 0 до 255: зелёный кажется светлее красного, а синий темнее всех. */
export function brightness(hex: string): number {
  const rgb = parseInt(hex.slice(1), 16);
  return 0.3 * (rgb >> 16) + 0.59 * ((rgb >> 8) & 255) + 0.11 * (rgb & 255);
}
/** Порядок пряжи в шкафу и на главной: от светлых цветов к тёмным. */
export const lightFirst = (yarns: Yarn[]) =>
  [...yarns].sort((a, b) => brightness(b.hex) - brightness(a.hex) || compareNames(a.color, b.color));
export const totalGrams = (list: Skein[]) => list.reduce((sum, k) => sum + k.weight_g, 0);

/** Пряжа, которая была, но закончилась: нет ни одного мотка ни на складе, ни у ковров. Известную, но не купленную не считаем. */
export const yarnsGone = (s: State) => {
  const had = everHad(
    s,
    s.purchases.filter((p) => !p.off_stock),
  );
  return s.yarns.filter((y) => had.has(y.id) && !s.skeins.some((k) => k.yarn_id === y.id));
};

/** Последнее действие, которое ещё можно отменить. */
export const lastUndoable = (s: State) => s.events.find((e) => e.can_undo && !e.undone);

/** День списания. У списания в работе своей даты нет, есть момент: день считаем в поясе человека, как и показываем. */
export const writeOffDay = (w: Pick<WriteOff, "date" | "at">) => w.date ?? today(new Date(w.at));
/** Ковры, которые оставили себе, и кто их списал. */
export const homeRugs = (s: State) =>
  s.home_uses.map((use) => ({ ...use, rug: s.rugs.find((r) => r.id === use.rug_id)! }));

/** Списания по действиям: из одного действия может прийти несколько материалов. Порядок остаётся. */
export const writeOffRecords = (list: WriteOff[]): WriteOff[][] => [
  ...list.reduce((m, w) => m.set(w.seq, [...(m.get(w.seq) ?? []), w]), new Map<number, WriteOff[]>()).values(),
];

/** Банки этого клея, в которых что-то осталось. */
export const cansOf = (s: State, materialId: string) => s.glue_cans.filter((c) => c.material_id === materialId);
/** Новые банки: их ещё не открывали. Одинаковые по весу вместе. */
export const newCanGroups = (cans: GlueCan[]): GlueCan[][] => [
  ...cans
    .filter(isNewCan)
    .reduce((groups, c) => groups.set(c.full_g, [...(groups.get(c.full_g) ?? []), c]), new Map<number, GlueCan[]>())
    .values(),
];
export const openCans = (cans: GlueCan[]) => cans.filter((c) => !isNewCan(c));
/** Остаток материала в единицах плана закупки: клей-основу считаем банками. */
export const materialUnits = (s: State, m: Material) => (m.kind === "glue" ? cansOf(s, m.id).length : m.qty);

/** Мотки пряжи на полке или банки клея. tare_g: вес пустой банки, если известен. */
export const unitsOf = (s: State, kind: "yarn" | "glue", id: string) =>
  kind === "yarn"
    ? shelfSkeins(s, id).map((k) => ({
        id: k.id,
        full_g: k.full_g,
        left_g: k.weight_g,
        tare_g: null,
        isWhole: isWhole(k),
      }))
    : cansOf(s, id).map((c) => ({ ...c, isWhole: isNewCan(c) }));
/** Полный вес мотка или банки из последней закупки. */
export const usualUnitG = (s: State, kind: "yarn" | "glue", id: string): number =>
  kind === "yarn"
    ? s.yarns.find((y) => y.id === id)!.skein_g
    : (s.purchases.flatMap((p) => p.items).find((i) => i.material_id === id)?.can_g ?? cansOf(s, id)[0]?.full_g ?? 0);

/** Вид товара словами, для списков и фильтров. */
export const kindName = (kind: Kind) => t(kind === "tool" ? "stock.tools" : `kind.${kind}`);
export const activeFrames = (s: State) => s.frames.filter((f) => !f.removed);
export const canvasOf = (s: State, frame: Frame): Canvas | undefined =>
  s.canvases.find((c) => c.frame_id === frame.id && isOnFrame(c));
/** Рама, на которой ковёр набивают. */
export const frameOf = (s: State, rug: Rug): Frame | undefined => {
  const canvas = s.canvases.find((c) => c.id === rug.canvas_id);
  return s.frames.find((f) => f.id === canvas?.frame_id);
};
/** Полотно проклеено, но ещё на раме. */
export const isGlued = (rugs: Rug[]) => rugs.some((r) => r.stage === "tufted");
/** За ковром ещё числится пряжа. */
export const isYarnOut = (s: State, rug: Rug) => skeinsAt(s, rug).length > 0;
export const withYarnOut = (s: State, rugs: Rug[]) => rugs.filter((r) => isYarnOut(s, r));
/** На ковёр уже ушли материалы: пряжа, а после проклейки и клей. Удалить такой ковёр нельзя. */
export const isRugUsed = (rug: Rug) => !isEntered(rug) && (rug.stage !== "tufting" || rug.yarn_g > 0);
/** Что с пряжей у ковров полотна. inWork: сколько мотков ещё у ковров. untouched: на сколько ковров её не брали. */
export const yarnProgress = (s: State, rugs: Rug[]) => ({
  inWork: s.skeins.filter((k) => rugs.some((r) => r.id === k.rug_id)).length,
  untouched: rugs.filter((r) => !r.yarn_g && !isYarnOut(s, r)).length,
});
export const rugsOf = (s: State, canvas?: Canvas) => s.rugs.filter((r) => r.canvas_id === canvas?.id);

/** Ковры на этих этапах. По нему считает главная и показывает списки склад. */
export const rugsAt = (s: State, ...steps: RugStep[]) => s.rugs.filter((r) => steps.some((step) => step === stepOf(r)));
/** День, когда ковёр продали или подарили. Когда подарили, могут и не помнить. */
export const goneOn = (rug: Rug) => (rug.stage === "gifted" ? rug.gifted_on : rug.sold_on) ?? "";
const lastGone = (a: Rug, b: Rug) => goneOn(b).localeCompare(goneOn(a));
/** Проданные или подаренные: последние сверху, без даты в конце. */
export const goneRugs = (s: State, step: "sold" | "gifted") => rugsAt(s, step).sort(lastGone);
/** Действующая продажа. После возврата её нет. */
export const activeSale = (s: State, rug: Rug) => s.sales.find((x) => x.rug_id === rug.id && !x.returned_on);

/** Где и за сколько ковёр выставлен сейчас или был в последний раз. Без platform: площадку не указали. price = null: не указали цену. */
export const listingsOf = (s: State, rug: Rug) =>
  s.listings
    .filter((x) => x.rug_id === rug.id)
    .map(({ id, platform_id, price }) => ({ id, price, platform: s.platforms.find((p) => p.id === platform_id) }));
export const isOnePrice = (list: { price: number | null }[]) => list.every((x) => x.price === list[0].price);
/** Дороже всего ковёр могут и не купить, поэтому в суммах участвует наименьшая цена. null: цену не указали. */
export function lowestPrice(s: State, rug: Rug): number | null {
  const prices = listingsOf(s, rug).flatMap((x) => x.price ?? []);
  return prices.length ? Math.min(...prices) : null;
}
/** За сколько выставлены все ковры. isExact: у каждого одна цена. grosz = null: цен нет ни у одного. */
export function listedSum(s: State) {
  const listed = rugsAt(s, "listed"),
    known = listed.flatMap((r) => lowestPrice(s, r) ?? []);
  return {
    isExact: known.length === listed.length && listed.every((r) => isOnePrice(listingsOf(s, r))),
    grosz: known.length || !listed.length ? known.reduce((sum, price) => sum + price, 0) : null,
  };
}
/** Сколько ковров выставлено на каждой площадке. Без названия: площадку не указали. */
export function platformCounts(s: State): { name?: string; n: number }[] {
  const places = rugsAt(s, "listed").flatMap((r): { platform?: Platform }[] => {
      const list = listingsOf(s, r);
      return list.length ? list : [{}];
    }),
    count = (id?: string) => places.filter((x) => x.platform?.id === id).length;
  return [...s.platforms.map((p) => ({ name: p.name, n: count(p.id) })), { n: count() }].filter((x) => x.n);
}

/** Название основного этапа: его можно поменять в «Ещё → Статусы ковра». */
export const stepName = (s: State, step: RugStep) => s.statuses.find((x) => x.id === step)!.name;
/** Почему ковёр списан: оставили себе или испорчен. */
export const scrappedName = (rug: Pick<Rug, "home_on">) => t(rug.home_on ? "archive.home" : "archive.scrapped");
/** Этап ковра словами: свой статус, если он есть. */
export function rugStepName(s: State, rug: Rug): string {
  const step = stepOf(rug),
    own = s.statuses.find((x) => x.id === rug.status_id)?.name;
  return own ?? (step === "scrapped" ? scrappedName(rug) : stepName(s, step));
}
/** Свои статусы этапа. */
export const ownStatuses = (s: State, step: RugStep) => s.statuses.filter((x) => x.stage === step && !x.system);

/** Виды материалов у магазина хранятся одной строкой через запятую. */
export const parseKinds = (kinds: string): Kind[] => KINDS.filter((k) => kinds.split(",").includes(k));

/** Мотки пряжи для плана закупки: целые и начатые, которых ещё хватит на работу. scraps: остатки, которые не считаем. */
export function planSkeins(s: State, yarnId: string) {
  const skeins = shelfSkeins(s, yarnId),
    have = skeins.filter((k) => isWhole(k) || k.weight_g > PLAN_SCRAP_G).length;
  return { have, scraps: skeins.length - have };
}

/** Строка плана закупки. Начатая банка клея считается за одну, взятые в работу мотки не считаются. */
export function planLine(s: State, rule: Minimum) {
  const { kind, name, yarn, material } = productOf(s, rule);
  const { have, scraps } = yarn ? planSkeins(s, yarn.id) : { have: materialUnits(s, material!), scraps: 0 };
  // Без своего количества советуем столько целых единиц, чтобы остаток стал выше минимума.
  const wholeUnits = Math.floor((rule.min_qty - have) / UNIT[kind]) + 1;
  return {
    rule,
    kind,
    name,
    yarn,
    have,
    scraps,
    low: have <= rule.min_qty,
    order: rule.order_qty ?? wholeUnits * UNIT[kind],
  };
}
export type PlanLine = ReturnType<typeof planLine>;
