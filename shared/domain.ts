// Справочники, единицы и ограничения, общие для сервера и экранов.

export const MATERIAL_KINDS = ["canvas", "glue", "spray", "stick", "backing", "tool"] as const;
export type MaterialKind = (typeof MATERIAL_KINDS)[number];
/** Всё, что бывает на складе, в том порядке, в котором это везде показано. Пряжа учитывается мотками, остальное движениями. */
export const KINDS = ["canvas", "yarn", "glue", "spray", "stick", "backing", "tool"] as const;
export type Kind = (typeof KINDS)[number];
/** Из чего делают ковёр. На них задают расход, из них складывается себестоимость. */
export const RUG_KINDS = ["canvas", "yarn", "glue", "spray", "stick", "backing"] as const satisfies Kind[];
export type RugKind = (typeof RUG_KINDS)[number];
/** Что, кроме пряжи, можно указать в расходе готового ковра. Полотно и клей общие на всю раму. */
export const USAGE_KINDS = ["backing", "stick"] as const satisfies RugKind[];
export type UsageKind = (typeof USAGE_KINDS)[number];

/** Что выбирают в закупке: вид товара или обслуживание инструментов. */
export type Bought = Kind | "service";
/** Название строки, под которой записано всё обслуживание. */
export const SERVICE_NAME = "Обслуживание";

export const SHOP_PLATFORMS = ["allegro", "aliexpress", "site", "offline", "other"] as const;
export type ShopPlatform = (typeof SHOP_PLATFORMS)[number];
/** У обычного магазина ссылки может не быть, а магазин на торговой площадке узнают и по названию. */
export const isShopLinkOptional = (platform: ShopPlatform) => platform !== "site";

/** Начатый моток, в котором столько граммов или меньше, для плана закупки не запас: на ковёр его не хватит. */
export const PLAN_SCRAP_G = 50;

export const WRITEOFF_REASONS = ["scraps", "defect", "lost", "fix", "other"] as const;
export type WriteOffReason = (typeof WRITEOFF_REASONS)[number];

/** В базе только целые числа: деньги в грошах, вес пряжи и клея-основы в граммах, площадь в см², клей-спрей в сотых долях штуки. */
export const GROSZ_PER_ZLOTY = 100;
export const GRAMS_PER_KG = 1_000;
/** Сколько единиц базы в одной единице, которую вводит человек: м², штука, грамм. */
export const UNIT: Record<Kind, number> = {
  yarn: 1,
  canvas: 10_000,
  backing: 10_000,
  glue: 1,
  spray: 100,
  stick: 1,
  tool: 1,
};
/** Запас антискользящей ткани с каждой стороны ковра. */
export const BACKING_MARGIN_CM = 2;
/** Пряжу и клей-основу покупают и считают штуками (мотки, банки), а расходуют граммами. */
export const isWeighed = (kind: Kind) => kind === "yarn" || kind === "glue";
/** Ткани меряют площадью. */
export const isCloth = (kind: Kind) => kind === "canvas" || kind === "backing";

/** Основные этапы ковра по порядку. tufted: набит и проклеен, полотно ещё на раме. shearing можно пропустить. «В продаже» (listed) — готовый ковёр, который выставили на площадке. sold и gifted: ковра больше нет, это два разных конца пути. */
export const RUG_STEPS = ["tufting", "tufted", "wait_shear", "shearing", "ready", "listed", "sold", "gifted"] as const;
export type RugStep = (typeof RUG_STEPS)[number];
export type RugStage = Exclude<RugStep, "listed"> | "scrapped";
/** Где моток: на полке, у ковра или закончился. */
export const SKEIN_STATES = ["shelf", "rug", "used"] as const;
export type SkeinState = (typeof SKEIN_STATES)[number];
export const stepOf = (rug: { stage: RugStage; listed: number }): RugStep | "scrapped" =>
  rug.stage === "ready" && rug.listed ? "listed" : rug.stage;

/** Ковёр стригут или его ещё только собираются стричь. */
export const isShearing = (rug: { stage: RugStage }) => rug.stage === "wait_shear" || rug.stage === "shearing";

/** Ковра больше нет: продан, подарен или списан, в том числе для дома. */
export const isGone = (rug: { stage: RugStage }) => ["sold", "gifted", "scrapped"].includes(rug.stage);

/** Ковёр готов или уже ушёл: продан, подарен. */
export const isFinished = (rug: { stage: RugStage }) => ["ready", "sold", "gifted"].includes(rug.stage);
/** Ковёр доделан, где бы он сейчас ни был. Испорченный сюда не входит. */
export const isMade = (rug: { stage: RugStage; home_on: string | null }) => isFinished(rug) || rug.home_on !== null;

/** Каким вносят ковёр, который сделали до приложения или мимо него. */
export const ENTRY_STEPS = ["wait_shear", "ready", "listed", "sold", "gifted"] as const satisfies RugStep[];
export type EntryStep = (typeof ENTRY_STEPS)[number];
/** Внесённый ковёр доделан и ещё в мастерской: обязательно говорят, есть ли на нём ткань. У ждущего стрижку это необязательно: спросим, когда он будет готов. */
export const isEnteredInStock = (step: EntryStep) => step === "ready" || step === "listed";
/** Ковёр внесли сразу на склад: полотна у него нет, расход не записан. */
export const isEntered = (rug: { canvas_id: string | null }) => rug.canvas_id === null;

/** Ковру можно указать расход без списания: он доделан или его внесли без рамы. Пряжу ковра с рамы до конца стрижки ведёт рама. */
export const canTellUsage = (rug: { stage: RugStage; home_on: string | null; canvas_id: string | null }) =>
  isMade(rug) || (isEntered(rug) && isShearing(rug));

/** Этап, который можно пропустить: из «Ждут стрижку» ковёр сразу отмечают готовым. */
export const isOptionalStep = (step: RugStep) => step === "shearing";

/** glued: проклеено, ковры ушли на стрижку, рама свободна. torn: порвалось и списано. */
export const CANVAS_STAGES = ["tufting", "glued", "torn"] as const;
export type CanvasStage = (typeof CANVAS_STAGES)[number];
/** Полотно ещё натянуто. То же условие есть в запросе canvasOnFrame. */
export const isOnFrame = (canvas: { stage: CanvasStage }) => canvas.stage === "tufting";

/** Силуэты, из которых человек выбирает свою иконку. */
export const USER_ICONS = ["man", "woman"] as const;
export type UserIcon = (typeof USER_ICONS)[number];

/** Наибольшая длина текста. Экран не даёт ввести больше, сервер проверяет. */
export const MAX_LENGTH = { name: 120, frameName: 60, userName: 60, comment: 200, url: 500, listName: 60 };
