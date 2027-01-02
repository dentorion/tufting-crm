// Экспорт одним понятным документом: JSON это он сам, а таблицы Excel строятся из него в sheets.ts.
// Наружу идут злотые, м², кг и штуки, а не внутренние единицы базы. Пустое всегда null.
import { isAdPaid } from "../../../shared/ads";
import { costOfRug } from "../../../shared/costs";
import { profitOf } from "../../../shared/profit";
import { isEntered, isGone, isOnFrame, type Kind, MATERIAL_KINDS, stepOf, UNIT } from "../../../shared/domain";
import { amount, type Amount, FORMAT, FORMAT_VERSION, packs, type Scope, zloty } from "../../../shared/exchange";
import { isPriced, PRICE_PER, unitPrice } from "../../../shared/prices";
import { byDue } from "../../../shared/production";
import { itemsTotal } from "../../../shared/purchases";
import { sumOf } from "../../../shared/sum";
import type {
  ExportSource,
  GlueCan,
  Move,
  PurchaseItem,
  Rug,
  RowChange,
  SkeinRow,
  State,
  YarnUsage,
} from "../../../shared/types";
import { t } from "../../i18n";
import { eventText } from "../events";
import { isInPeriod } from "../period";
import {
  boughtAs,
  cansOf,
  hasGoods,
  inStock,
  isWhole,
  openCans,
  productOf,
  scrappedName,
  shelfSkeins,
  stepName,
  totalGrams,
  writeOffDay,
} from "../stock";
import { ownUsage } from "../usage";
import { causeText, isManual } from "../writeoffs";

const optZloty = (grosz: number | null) => (grosz === null ? null : zloty(grosz));
const text = (s: string | null) => s || null;

/** О каком товаре запись. */
function product(s: State, link: { yarn_id: string | null; material_id: string | null }) {
  const { kind, name } = productOf(s, link);
  return { kind, kindName: t(`kind.${kind}`), yarnId: link.yarn_id, materialId: link.material_id, name };
}

function purchaseItem(s: State, i: PurchaseItem) {
  const about = product(s, i),
    { kind } = about;
  // Цена за то же, за что её показывают диаграммы: 100 г, м², кг. Остальное за штуку.
  const per = amount(kind, isPriced(kind) ? PRICE_PER[kind] : UNIT[kind]);
  return {
    id: i.id,
    ...about,
    ...packs(kind, i.qty),
    /** Вес одного мотка или одной банки. */
    packGrams: i.skein_g ?? i.can_g,
    /** Обслуживание инструментов: на склад не приходит. */
    isService: boughtAs(s, i) === "service",
    total: zloty(i.total),
    unitPrice: zloty(unitPrice(kind, [i])),
    unitPricePer: per,
  };
}
function purchases({ state: s, changes }: ExportSource, period: string) {
  const author = new Map(changes.filter((c) => c.source === "purchases" && !c.before).map((c) => [c.id, c.user]));
  return s.purchases
    .filter((p) => isInPeriod(p.bought_on, period))
    .map((p) => ({
      id: p.id,
      date: p.bought_on,
      shopId: p.shop_id,
      addedToStock: !p.off_stock && hasGoods(s, p),
      comment: text(p.comment),
      addedBy: author.get(p.id) ?? null,
      total: zloty(itemsTotal(p.items)),
      items: p.items.map((i) => purchaseItem(s, i)),
    }));
}

/** Минимум из плана закупки, в мотках, банках или единицах склада. */
function minimum(s: State, kind: Kind, id: string): Amount | null {
  const rule = s.minimums.find((m) => (m.yarn_id ?? m.material_id) === id);
  return rule ? packs(kind, rule.min_qty) : null;
}
/** Что есть сейчас. Закончившееся сюда не входит. */
export function stock(s: State) {
  const yarns = s.yarns
    .filter((y) => s.skeins.some((k) => k.yarn_id === y.id))
    .map((y) => {
      const shelf = shelfSkeins(s, y.id),
        whole = shelf.filter(isWhole).length;
      return {
        ...product(s, { yarn_id: y.id, material_id: null }),
        ...amount("yarn", totalGrams(shelf)),
        wholePacks: whole,
        openPacks: shelf.length - whole,
        /** Мотки, которые сейчас у ковров. В quantity их нет. */
        skeinsInWork: s.skeins.filter((k) => k.yarn_id === y.id && k.state === "rug").length,
        minimum: minimum(s, "yarn", y.id),
      };
    });
  const materials = MATERIAL_KINDS.flatMap((kind) =>
    inStock(s, kind).map((m) => {
      const cans = kind === "glue" ? cansOf(s, m.id) : null,
        open = cans && openCans(cans).length;
      return {
        ...product(s, { yarn_id: null, material_id: m.id }),
        ...amount(kind, m.qty),
        wholePacks: cans && cans.length - open!,
        openPacks: open,
        skeinsInWork: null,
        minimum: minimum(s, kind, m.id),
      };
    }),
  );
  return [...yarns, ...materials];
}

const rugStageName = (s: State, stage: ReturnType<typeof stepOf>, rug: Pick<Rug, "home_on">) =>
  stage === "scrapped" ? scrappedName(rug) : stepName(s, stage);
/** Когда ковёр попал на каждый этап, по порядку. Идём от нынешнего состояния назад: в записях для отмены лежат прежние значения. */
function stageHistory(s: State, rug: Rug, changes: RowChange[]) {
  const found: { stage: ReturnType<typeof stepOf>; stageName: string; at: string }[] = [];
  let now = { stage: rug.stage, listed: rug.listed, home_on: rug.home_on };
  for (const { at, before } of changes) {
    const was = before && { ...now, ...before },
      stage = stepOf(now);
    if (!was || stepOf(was) !== stage) found.unshift({ stage, stageName: rugStageName(s, stage, now), at });
    if (!was) break;
    now = was;
  }
  return found;
}
/** Ковры, которые есть сейчас: не проданы, не подарены и не списаны. */
export const currentRugs = (s: State) => s.rugs.filter((r) => !isGone(r));
function rugs({ state: s, changes }: ExportSource, list: Rug[]) {
  return list.map((r) => {
    const canvas = s.canvases.find((c) => c.id === r.canvas_id),
      stage = stepOf(r);
    const cost = costOfRug(s, r),
      profit = profitOf(s, r),
      usage = ownUsage(s, r),
      backing = s.writeoffs.filter((w) => w.rug_id === r.id && w.material_id && productOf(s, w).kind === "backing");
    return {
      id: r.id,
      /** Пусто: ковёр внесли без полотна, расход на него не записан. */
      canvasId: r.canvas_id,
      name: r.name,
      widthCm: r.width_cm,
      lengthCm: r.length_cm,
      /** Площадь по макету. Пусто: её не считали. */
      areaCm2: r.area_cm2,
      stage,
      stageName: rugStageName(s, stage, r),
      /** Свой статус внутри этапа. */
      statusId: r.status_id,
      statusName: s.statuses.find((x) => x.id === r.status_id)?.name ?? null,
      stageHistory: stageHistory(
        s,
        r,
        changes.filter((c) => c.source === "rugs" && c.id === r.id),
      ),
      yarnGrams: r.yarn_g,
      backingM2: amount(
        "backing",
        backing.reduce((n, w) => n + w.qty, 0),
      ).quantity,
      /** Пусто: ковёр внесли уже проданным или подаренным, о ткани не спрашивали. */
      hasBacking: isEntered(r) && isGone(r) && !r.has_backing ? null : !!r.has_backing,
      isBackingFromScraps: !!r.scrap_backing,
      backedAt: r.backed_at,
      hasMockup: !!canvas?.mockup,
      hasPhoto: !!r.photo,
      giftedOn: r.gifted_on,
      giftComment: text(r.gift_comment),
      /** День есть, если ковёр списали для домашнего использования. */
      homeOn: r.home_on,
      homeComment: text(r.home_comment),
      /** Материалы с рамы: свои и доля общих по площади. missing: чего в сумме ещё нет. */
      materialCost: cost && zloty(sumOf(cost.lines, (x) => x.cost)),
      materialCostLines: cost?.lines.map((x) => ({
        kind: x.kind,
        kindName: t(`kind.${x.kind}`),
        /** Пусто: взято по норме, расход не записан. */
        ...(x.qty === null ? { quantity: null, unit: null } : amount(x.kind, x.qty)),
        cost: zloty(x.cost),
        isApproximate: x.isApprox,
      })),
      materialCostMissing: cost?.missing ?? [],
      /** Себестоимость, которую назвали по памяти. */
      ownCost: optZloty(r.own_cost),
      /** Что указали без списания со склада. Цены закреплены в день записи. */
      usageCost: usage.lines.length ? optZloty(usage.total) : null,
      usage: usage.lines.map((x) => ({
        id: x.id,
        kind: x.use,
        kindName: t(`kind.${x.use}`),
        name: x.name,
        yarnId: x.yarn_id,
        ...amount(x.use, x.qty),
        cost: optZloty(x.cost),
        pricedOn: x.priced_on,
      })),
      /** Цена без материалов, комиссии, доставки и рекламы. Пусто: не продан или расход не указан. */
      profit: optZloty(profit?.total ?? null),
      isProfitApproximate: profit?.isApprox ?? false,
      /** Площадки и цены. Действуют на этапе listed, в остальное время это прошлые. */
      listings: s.listings
        .filter((x) => x.rug_id === r.id)
        .map((x) => ({
          id: x.id,
          platformId: x.platform_id,
          platformName: s.platforms.find((p) => p.id === x.platform_id)?.name ?? null,
          price: optZloty(x.price),
        })),
    };
  });
}
const CANVAS_ENDS = {
  "canvas.unframe": "unframed",
  "canvas.tear": "torn",
  "frame.remove": "removed_with_frame",
} as const;
const canvases = (s: State) =>
  s.canvases.map((c) => ({
    id: c.id,
    frameId: c.frame_id,
    number: c.number,
    stretchedOn: c.stretched_on,
    isOnFrame: isOnFrame(c),
    widthCm: c.width_cm,
    lengthCm: c.length_cm,
    workWidthCm: c.work_w_cm,
    workLengthCm: c.work_l_cm,
    stage: c.stage,
    glueGrams: c.glue_g,
    endedAs: c.ended ? CANVAS_ENDS[c.ended.type] : null,
    endedAt: c.ended?.at ?? null,
    endedBy: c.ended?.user ?? null,
    hasMockup: !!c.mockup,
  }));
const frames = (s: State) =>
  s.frames.map((f) => ({
    id: f.id,
    name: f.name,
    widthCm: f.width_cm,
    lengthCm: f.length_cm,
    workWidthCm: f.work_w_cm,
    workLengthCm: f.work_l_cm,
    isRemoved: !!f.removed,
  }));
const sales = (s: State) =>
  s.sales.map((x) => ({
    id: x.id,
    rugId: x.rug_id,
    date: x.sold_on,
    status: x.returned_on ? ("returned" as const) : ("sold" as const),
    price: zloty(x.price),
    platform: text(x.platform),
    fee: optZloty(x.fee),
    shipping: optZloty(x.shipping),
    comment: text(x.comment),
    returnedOn: x.returned_on,
    returnComment: text(x.return_comment),
  }));
const ads = (s: State) =>
  s.ads.map((x) => ({
    id: x.id,
    date: x.date,
    rugId: x.rug_id,
    /** Есть и у ковра, которого в приложении нет. Пусто: реклама общая. */
    rugName: s.rugs.find((r) => r.id === x.rug_id)?.name ?? text(x.rug_name),
    platformId: x.platform_id,
    platform: s.platforms.find((p) => p.id === x.platform_id)?.name ?? null,
    type: x.type,
    typeName: t(`ad.type.${x.type}`),
    status: x.status,
    statusName: t(`ad.status.${x.status}`),
    days: x.days,
    cost: zloty(x.cost),
    /** Входит в «Потрачено»: активная и завершённая. */
    isPaid: isAdPaid(x.status),
    comment: text(x.comment),
  }));
const writeOffs = (s: State) =>
  s.writeoffs.map((w) => {
    const about = product(s, w);
    return {
      id: w.id,
      historyNumber: w.seq,
      date: writeOffDay(w),
      at: w.at,
      user: w.user,
      action: w.type,
      isManual: isManual(w),
      reason: w.reason,
      cause: causeText(w),
      comment: text(w.comment),
      ...about,
      ...amount(about.kind, w.qty),
      canvasId: w.canvas_id,
      rugId: w.rug_id,
    };
  });

const shops = (s: State) =>
  s.shops.map((x) => ({
    id: x.id,
    name: x.name,
    platform: x.platform,
    platformName: t(`platform.${x.platform}`),
    url: text(x.url),
    kinds: x.kinds ? (x.kinds.split(",") as Kind[]) : [],
    comment: text(x.comment),
    isInList: !x.removed,
  }));
const yarns = (s: State) =>
  s.yarns.map((y) => ({
    id: y.id,
    brand: y.brand,
    model: y.model,
    color: y.color,
    colorName: text(y.color_name),
    colorHex: y.hex,
    skeinGrams: y.skein_g,
    skeinMeters: y.skein_m,
    /** Есть в списке «Ещё → Пряжа». */
    isInCatalog: !y.removed,
  }));
const materials = (s: State) =>
  s.materials.map((m) => ({
    id: m.id,
    kind: m.kind,
    kindName: t(`kind.${m.kind}`),
    name: m.name,
    isService: !!m.service,
  }));

/** Только те записи, на которые кто-то ссылается. */
const used = <T extends { id: string }>(list: T[], ids: (string | null)[]) => list.filter((x) => ids.includes(x.id));
/** Пряжа и материалы, о которых говорят записи. */
const productsOf = (s: State, list: { yarnId: string | null; materialId: string | null }[]) => ({
  yarns: used(
    yarns(s),
    list.map((x) => x.yarnId),
  ),
  materials: used(
    materials(s),
    list.map((x) => x.materialId),
  ),
});

function purchasesPart(src: ExportSource, period: string) {
  const list = purchases(src, period);
  return {
    purchases: list,
    shops: used(
      shops(src.state),
      list.map((p) => p.shopId),
    ),
    ...productsOf(
      src.state,
      list.flatMap((p) => p.items),
    ),
  };
}
function stockPart(src: ExportSource) {
  const { state: s } = src,
    now = stock(s),
    ours = rugs(src, currentRugs(s));
  // Ковёр могли уже снять с рамы: его полотно тоже нужно, иначе ссылка ведёт в никуда.
  const work = canvases(s).filter((c) => c.isOnFrame || ours.some((r) => r.canvasId === c.id));
  return {
    stock: now,
    rugs: ours,
    canvases: work,
    frames: frames(s).filter((f) => !f.isRemoved || work.some((c) => c.frameId === f.id)),
    statuses: used(
      statuses(s),
      ours.map((r) => r.statusId),
    ),
    platforms: used(
      platforms(s),
      ours.flatMap((r) => r.listings.map((x) => x.platformId)),
    ),
    ...productsOf(s, now),
  };
}
const statuses = (s: State) =>
  s.statuses.map((x) => ({ id: x.id, name: x.name, stage: x.stage, isBuiltIn: !!x.system, order: x.sort }));
const platforms = (s: State) => s.platforms.map((p) => ({ id: p.id, name: p.name, isRemoved: !!p.removed }));

function everything(src: ExportSource) {
  const { state: s } = src;
  const kindOf = new Map(s.materials.map((m) => [m.id, m.kind]));
  return {
    purchases: purchases(src, ""),
    stock: stock(s),
    shops: shops(s),
    rugs: rugs(src, s.rugs),
    sales: sales(s),
    ads: ads(s),
    writeOffs: writeOffs(s),
    frames: frames(s),
    canvases: canvases(s),
    purchasePlan: s.minimums.map((m) => {
      const about = product(s, m);
      return {
        id: m.id,
        ...about,
        minimum: packs(about.kind, m.min_qty),
        order: m.order_qty === null ? null : packs(about.kind, m.order_qty),
      };
    }),
    /** due: дата или только месяц «2027-05». */
    productionPlans: [...s.production_plans].sort(byDue).map((p) => ({
      id: p.id,
      event: p.title,
      due: p.due,
      rug: p.comment,
      leadDays: p.lead_days,
      doneOn: p.done_on,
      isYearly: !!p.yearly,
    })),
    /** Примерный расход на ковёр 80 × 80 см. */
    rugNorms: s.rug_norms.map((n) => ({ kind: n.id, kindName: t(`kind.${n.id}`), ...amount(n.id, n.qty) })),
    yarns: yarns(s),
    materials: materials(s),
    yarnBrands: s.brands.map((b) => ({ id: b.id, name: b.name })),
    yarnModels: s.models.map((m) => ({ id: m.id, brandId: m.brand_id, name: m.name })),
    platforms: platforms(s),
    statuses: statuses(s),
    users: s.users.map((u) => ({ id: u.id, name: u.name })),
    /** Каждый моток, в том числе закончившийся. */
    skeins: (src.tables.skeins as SkeinRow[]).map((k) => ({
      id: k.id,
      yarnId: k.yarn_id,
      purchaseItemId: k.item_id,
      fullGrams: k.full_g,
      leftGrams: k.weight_g,
      state: k.state,
      rugId: k.rug_id,
      cost: zloty(k.cost),
    })),
    yarnUsage: (src.tables.yarn_usage as YarnUsage[]).map((u) => ({
      id: u.id,
      historyNumber: u.seq,
      skeinId: u.skein_id,
      rugId: u.rug_id,
      grams: u.grams,
      cost: zloty(u.cost),
    })),
    glueCans: (src.tables.glue_cans as GlueCan[]).map((c) => ({
      id: c.id,
      materialId: c.material_id,
      purchaseItemId: c.item_id,
      fullGrams: c.full_g,
      leftGrams: c.left_g,
      emptyCanGrams: c.tare_g,
    })),
    /** Приход материалов с плюсом, расход с минусом. Остаток это их сумма. */
    materialMoves: (src.tables.moves as Move[]).map((m) => ({
      id: m.id,
      historyNumber: m.seq,
      materialId: m.material_id,
      ...amount(kindOf.get(m.material_id)!, m.qty),
      cost: zloty(m.cost),
      purchaseItemId: m.item_id,
      canvasId: m.canvas_id,
      rugId: m.rug_id,
    })),
    history: src.events.map((e) => ({
      number: e.seq,
      at: e.at,
      user: e.user,
      action: e.type,
      text: eventText(e),
      isUndone: !!e.undone,
    })),
  };
}
export type Everything = ReturnType<typeof everything>;

export type ExportOptions = { scope: Scope; period: string; timeZone: string; now?: Date };
/** period: как в фильтре закупок, "" весь. На другие разделы не влияет. */
export function exportDocument(src: ExportSource, { scope, period, timeZone, now = new Date() }: ExportOptions) {
  const parts: Partial<Everything> =
    scope === "all" ? everything(src) : scope === "stock" ? stockPart(src) : purchasesPart(src, period);
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    exportedAt: now.toISOString(),
    scope,
    period: scope === "purchases" ? text(period) : null,
    timeZone,
    currency: "PLN",
    ...parts,
    // Для «Импорта»: таблицы базы один в один. Другим программам хватает разделов выше.
    ...(scope === "all" && { restore: src.tables }),
  };
}
export type ExportDocument = ReturnType<typeof exportDocument>;
