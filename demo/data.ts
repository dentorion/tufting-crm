// Пробная мастерская: что покупали, какие ковры делали и что с ними стало. day: за сколько дней до конца истории.
import type { Kind, MaterialKind, ShopPlatform, WriteOffReason } from "../shared/domain";

const norway = (color: string, hex: string) => ({
  brand: "YarnArt",
  model: "Norway",
  color,
  hex,
  skein_g: 100,
  skein_m: 90,
});
const maxi = (color: string, hex: string) => ({
  brand: "Alize",
  model: "Superlana Maxi",
  color,
  hex,
  skein_g: 100,
  skein_m: 100,
});
const bulky = (color: string, hex: string) => ({
  brand: "Himalaya",
  model: "Everyday Bulky",
  color,
  hex,
  skein_g: 100,
  skein_m: 60,
});
const snow = (color: string, hex: string) => ({
  brand: "Drops",
  model: "Snow",
  color,
  hex,
  skein_g: 50,
  skein_m: 50,
});

export const YARNS = {
  black: norway("30", "#26252b"),
  white: norway("01", "#f3efe4"),
  mustard: norway("12", "#d99a2b"),
  brick: norway("45", "#b5482f"),
  forest: norway("87", "#3f6b4a"),
  powder: norway("63", "#e3a9a5"),
  blue: norway("71", "#5f83a6"),
  hazel: maxi("240", "#8a6242"),
  beige: maxi("152", "#cdb79a"),
  sand: maxi("Тёплый песочный меланж", "#dcbf8d"),
  lilac: bulky("03", "#7b5a9c"),
  teal: bulky("18", "#3ba7a0"),
  gray: snow("53", "#7d828a"),
  raspberry: snow("11", "#cf4a66"),
};
export type YarnKey = keyof typeof YARNS;

export const MATERIALS = {
  canvas: { kind: "canvas", name: "Полотно для тафтинга" },
  backing: { kind: "backing", name: "Ткань с точками, серая" },
  glue: { kind: "glue", name: "Латексный клей" },
  spray: { kind: "spray", name: "Клей-спрей для ткани" },
  stick: { kind: "stick", name: "Клеевые палочки 11 мм" },
  gun: { kind: "tool", name: "Тафтинг-пистолет" },
  clipper: { kind: "tool", name: "Машинка для стрижки ковров" },
  scissors: { kind: "tool", name: "Ножницы изогнутые" },
  needles: { kind: "tool", name: "Иглы для пистолета" },
} satisfies Record<string, { kind: MaterialKind; name: string }>;
export type MaterialKey = keyof typeof MATERIALS;

type ShopData = { name: string; platform: ShopPlatform; url?: string; kinds: Kind[]; comment?: string };
/** Адреса только общие: ссылок на настоящие товары здесь нет. */
export const SHOPS = {
  allegro: {
    name: "Allegro",
    platform: "allegro",
    url: "https://allegro.pl",
    kinds: ["yarn", "glue", "spray", "stick"],
  },
  ali: { name: "AliExpress", platform: "aliexpress", url: "https://www.aliexpress.com", kinds: ["tool", "stick"] },
  yarn: {
    name: "Пряжа онлайн",
    platform: "site",
    url: "https://example.com",
    kinds: ["yarn"],
    comment: "Адрес условный",
  },
  cloth: { name: "Ткани на рынке", platform: "offline", kinds: ["canvas", "backing"], comment: "Режут от метра" },
} satisfies Record<string, ShopData>;

/** qty: мотки, банки, штуки или м² ткани. zl: сколько заплатили за всё. */
type Bought = { what: YarnKey | MaterialKey; qty: number; zl: number };
type PurchaseData = { day: number; shop: keyof typeof SHOPS | null; items: Bought[] };
export const CAN_G = 5_000;
export const PURCHASES: PurchaseData[] = [
  {
    day: 104,
    shop: "ali",
    items: [
      { what: "gun", qty: 1, zl: 489 },
      { what: "needles", qty: 3, zl: 42 },
      { what: "scissors", qty: 1, zl: 38.5 },
    ],
  },
  {
    day: 103,
    shop: "cloth",
    items: [
      { what: "canvas", qty: 9, zl: 261 },
      { what: "backing", qty: 3, zl: 81 },
    ],
  },
  {
    day: 102,
    shop: "yarn",
    items: [
      { what: "mustard", qty: 8, zl: 92 },
      { what: "brick", qty: 6, zl: 69 },
      { what: "white", qty: 9, zl: 103.5 },
      { what: "blue", qty: 10, zl: 115 },
      { what: "black", qty: 6, zl: 69 },
    ],
  },
  {
    day: 101,
    shop: "allegro",
    items: [
      { what: "glue", qty: 1, zl: 118 },
      { what: "spray", qty: 2, zl: 57.8 },
      { what: "stick", qty: 50, zl: 29.9 },
    ],
  },
  {
    day: 92,
    shop: "allegro",
    items: [
      { what: "hazel", qty: 10, zl: 109 },
      { what: "beige", qty: 14, zl: 152.6 },
    ],
  },
  { day: 82, shop: "ali", items: [{ what: "clipper", qty: 1, zl: 315 }] },
  {
    day: 80,
    shop: "yarn",
    items: [
      { what: "black", qty: 8, zl: 94.4 },
      { what: "white", qty: 9, zl: 106.2 },
      { what: "mustard", qty: 5, zl: 59 },
    ],
  },
  {
    day: 69,
    shop: "yarn",
    items: [
      { what: "forest", qty: 17, zl: 200.6 },
      { what: "teal", qty: 6, zl: 83.4 },
      { what: "gray", qty: 10, zl: 79 },
    ],
  },
  {
    day: 66,
    shop: "cloth",
    items: [
      { what: "canvas", qty: 6, zl: 180 },
      { what: "backing", qty: 2, zl: 56 },
    ],
  },
  {
    day: 58,
    shop: "allegro",
    items: [
      { what: "powder", qty: 9, zl: 99 },
      { what: "glue", qty: 1, zl: 124 },
      { what: "spray", qty: 2, zl: 59 },
    ],
  },
  {
    day: 50,
    shop: "yarn",
    items: [
      { what: "raspberry", qty: 16, zl: 124.8 },
      { what: "lilac", qty: 10, zl: 139 },
      { what: "gray", qty: 8, zl: 63.2 },
      { what: "blue", qty: 6, zl: 72 },
    ],
  },
  { day: 38, shop: "allegro", items: [{ what: "sand", qty: 11, zl: 137.5 }] },
  {
    day: 30,
    shop: "cloth",
    items: [
      { what: "canvas", qty: 5, zl: 155 },
      { what: "backing", qty: 0.5, zl: 14.5 },
    ],
  },
  {
    day: 24,
    shop: "yarn",
    items: [
      { what: "mustard", qty: 7, zl: 84 },
      { what: "white", qty: 6, zl: 72 },
      { what: "brick", qty: 9, zl: 108 },
      { what: "teal", qty: 6, zl: 86.4 },
    ],
  },
  {
    day: 13,
    shop: "allegro",
    items: [
      { what: "stick", qty: 30, zl: 19.9 },
      { what: "lilac", qty: 5, zl: 72 },
      { what: "beige", qty: 3, zl: 33.9 },
      { what: "hazel", qty: 5, zl: 56.5 },
    ],
  },
  { day: 6, shop: null, items: [{ what: "scissors", qty: 1, zl: 24 }] },
];

/** Физический размер и рабочая зона, см. */
export const FRAMES = {
  big: { name: "Большая", width_cm: 160, length_cm: 120, work_w_cm: 140, work_l_cm: 100 },
  middle: { name: "Средняя", width_cm: 120, length_cm: 100, work_w_cm: 100, work_l_cm: 80 },
  small: { name: "Малая", width_cm: 100, length_cm: 100, work_w_cm: 80, work_l_cm: 80 },
};

export type Pattern = "hills" | "dots" | "waves" | "rings" | "checks" | "sun" | "stripes" | "slice";
/** Ткань при завершении: да, пока нет, из обрезка. */
type Backing = "cloth" | "none" | "scrap";
type Sale = { day: number; zl: number; platform: string; fee?: number; shipping?: number; comment?: string };
export type RugData = {
  name: string;
  w: number;
  l: number;
  pattern: Pattern;
  round?: true;
  /** Доли пряжи, вместе 1. Первая пряжа это фон. */
  yarn: Partial<Record<YarnKey, number>>;
  shearing?: number;
  spoiled?: { day: number; comment: string };
  ready?: { day: number; backing: Backing };
  /** platforms: где выставлен. Без них: там, где потом продан, или на OLX. */
  listed?: { day: number; zl: number; platforms?: string[] };
  sale?: Sale;
  returned?: { day: number; comment: string; relist: number };
  /** Свой статус из STATUSES. */
  status?: string;
};
type CanvasData = {
  frame: keyof typeof FRAMES;
  start: number;
  /** Отдельная отметка «Полотно проклеено». Без неё клей записан при снятии с рамы. */
  glued?: number;
  off?: number;
  torn?: number;
  /** Вес клея не записан. */
  unweighed?: true;
  rugs: RugData[];
};

export const CANVASES: CanvasData[] = [
  {
    frame: "big",
    start: 98,
    glued: 92,
    off: 91,
    rugs: [
      {
        name: "Закат над холмами",
        w: 60,
        l: 80,
        pattern: "hills",
        yarn: { mustard: 0.45, brick: 0.35, black: 0.2 },
        ready: { day: 88, backing: "cloth" },
        listed: { day: 87, zl: 490 },
        sale: { day: 80, zl: 490, platform: "allegro", fee: 53.9, shipping: 18.99 },
      },
      {
        name: "Горошек",
        w: 50,
        l: 50,
        pattern: "dots",
        yarn: { white: 0.7, blue: 0.3 },
        ready: { day: 87, backing: "none" },
        listed: { day: 86, zl: 260 },
        sale: { day: 70, zl: 240, platform: "olx", shipping: 16.5, comment: "Покупатель торговался" },
      },
    ],
  },
  {
    frame: "middle",
    start: 95,
    off: 86,
    rugs: [
      {
        name: "Морские волны",
        w: 80,
        l: 50,
        pattern: "waves",
        yarn: { blue: 0.6, white: 0.4 },
        ready: { day: 82, backing: "cloth" },
        listed: { day: 81, zl: 420 },
        sale: { day: 62, zl: 420, platform: "allegro", fee: 46.2, shipping: 18.99 },
        returned: { day: 50, comment: "Не подошёл по цвету", relist: 390 },
      },
    ],
  },
  {
    frame: "small",
    start: 89,
    torn: 85,
    rugs: [
      { name: "Годовые кольца, первая попытка", w: 60, l: 60, pattern: "rings", yarn: { beige: 0.6, hazel: 0.4 } },
    ],
  },
  {
    frame: "small",
    start: 83,
    off: 76,
    rugs: [
      {
        name: "Годовые кольца",
        w: 60,
        l: 60,
        pattern: "rings",
        round: true,
        yarn: { beige: 0.6, hazel: 0.4 },
        ready: { day: 73, backing: "cloth" },
        listed: { day: 72, zl: 380 },
        sale: { day: 58, zl: 380, platform: "site", shipping: 17 },
      },
    ],
  },
  {
    frame: "big",
    start: 78,
    glued: 71,
    off: 70,
    rugs: [
      {
        name: "Шахматка в прихожую",
        w: 90,
        l: 60,
        pattern: "checks",
        yarn: { white: 0.5, black: 0.5 },
        ready: { day: 66, backing: "cloth" },
        listed: { day: 65, zl: 520 },
        sale: { day: 44, zl: 500, platform: "allegro", fee: 55, shipping: 21.99 },
      },
      {
        name: "Солнце в детскую",
        w: 45,
        l: 45,
        pattern: "sun",
        round: true,
        yarn: { mustard: 0.7, white: 0.3 },
        ready: { day: 65, backing: "scrap" },
        sale: { day: 40, zl: 220, platform: "personal", comment: "Подарок на день рождения" },
      },
    ],
  },
  {
    frame: "middle",
    start: 68,
    off: 60,
    rugs: [
      {
        name: "Лесная тропа",
        w: 70,
        l: 50,
        pattern: "waves",
        yarn: { forest: 0.7, beige: 0.3 },
        shearing: 58,
        spoiled: { day: 57, comment: "Машинка прорезала полотно" },
      },
    ],
  },
  {
    frame: "small",
    start: 56,
    off: 49,
    rugs: [
      {
        name: "Полосатое утро",
        w: 75,
        l: 50,
        pattern: "stripes",
        yarn: { powder: 0.5, gray: 0.5 },
        ready: { day: 45, backing: "cloth" },
        listed: { day: 43, zl: 390 },
        sale: { day: 19, zl: 390, platform: "olx", shipping: 16.5 },
      },
    ],
  },
  {
    frame: "big",
    start: 48,
    glued: 41,
    off: 40,
    rugs: [
      {
        name: "Радуга",
        w: 70,
        l: 50,
        pattern: "rings",
        yarn: { raspberry: 0.3, blue: 0.3, lilac: 0.25, white: 0.15 },
        ready: { day: 36, backing: "cloth" },
        listed: { day: 34, zl: 450 },
        sale: { day: 12, zl: 450, platform: "allegro", fee: 49.5, shipping: 18.99 },
      },
      {
        name: "Лунная дорожка",
        w: 60,
        l: 60,
        pattern: "sun",
        round: true,
        yarn: { lilac: 0.55, gray: 0.45 },
        ready: { day: 35, backing: "cloth" },
        listed: { day: 33, zl: 410 },
      },
    ],
  },
  {
    frame: "middle",
    start: 36,
    off: 28,
    rugs: [
      {
        name: "Большой ковёр в гостиную у окна, песочный с бирюзовой волной",
        w: 95,
        l: 65,
        pattern: "waves",
        yarn: { sand: 0.65, teal: 0.35 },
        ready: { day: 23, backing: "cloth" },
        status: "Упакован",
      },
    ],
  },
  {
    frame: "big",
    start: 26,
    glued: 19,
    off: 18,
    rugs: [
      {
        name: "Апельсиновая долька",
        w: 50,
        l: 50,
        pattern: "slice",
        round: true,
        yarn: { mustard: 0.75, white: 0.25 },
        ready: { day: 14, backing: "cloth" },
        listed: { day: 13, zl: 290, platforms: ["allegro", "olx"] },
        sale: { day: 5, zl: 290, platform: "site", shipping: 17 },
      },
      {
        name: "Черничный пирог",
        w: 50,
        l: 50,
        pattern: "checks",
        yarn: { lilac: 0.6, powder: 0.4 },
        ready: { day: 12, backing: "none" },
        status: "Ждёт фото",
      },
      {
        name: "Кофейная пауза",
        w: 40,
        l: 60,
        pattern: "stripes",
        yarn: { hazel: 0.6, beige: 0.4 },
        shearing: 3,
      },
    ],
  },
  {
    frame: "small",
    start: 16,
    off: 8,
    unweighed: true,
    rugs: [
      { name: "Мятные холмы", w: 70, l: 50, pattern: "hills", yarn: { teal: 0.5, forest: 0.3, white: 0.2 } },
      { name: "Подставка под чайник", w: 25, l: 25, pattern: "slice", round: true, yarn: { brick: 0.7, sand: 0.3 } },
    ],
  },
  {
    frame: "middle",
    start: 9,
    glued: 2,
    rugs: [{ name: "Северное сияние", w: 80, l: 55, pattern: "waves", yarn: { forest: 0.5, lilac: 0.3, blue: 0.2 } }],
  },
  {
    frame: "big",
    start: 5,
    rugs: [
      { name: "Осенние листья", w: 70, l: 70, pattern: "dots", yarn: { brick: 0.5, mustard: 0.3, hazel: 0.2 } },
      { name: "Маковое поле", w: 50, l: 60, pattern: "dots", yarn: { raspberry: 0.6, forest: 0.4 } },
    ],
  },
];

export const STATUSES = [
  { day: 100, stage: "ready", name: "Ждёт фото" },
  { day: 100, stage: "ready", name: "Упакован" },
];

/** qty: граммы, штуки или м² ткани. */
type WriteOffData = { day: number; what: YarnKey | MaterialKey; qty: number; reason: WriteOffReason; comment?: string };
export const WRITEOFFS: WriteOffData[] = [
  { day: 90, what: "needles", qty: 1, reason: "defect", comment: "Сломалась игла" },
  { day: 64, what: "white", qty: 35, reason: "scraps", comment: "Пробник на обрезке" },
  { day: 47, what: "canvas", qty: 0.3, reason: "defect", comment: "Затяжка по краю" },
  { day: 32, what: "stick", qty: 4, reason: "lost" },
  { day: 27, what: "backing", qty: 0.2, reason: "scraps" },
  { day: 15, what: "glue", qty: 120, reason: "other", comment: "Засохло по краям банки" },
  { day: 7, what: "gray", qty: 20, reason: "scraps" },
];
/** Когда заканчивались банки спрея. */
export const SPRAY_EMPTY = [74, 42, 11];

/** Меньше или столько: пора заказать. Пряжа в мотках, клей в банках, спрей в штуках, ткань в м². */
export const MINIMUMS: { what: YarnKey | MaterialKey; min: number; order?: number }[] = [
  { what: "black", min: 5, order: 10 },
  { what: "white", min: 3, order: 10 },
  { what: "gray", min: 4, order: 10 },
  { what: "spray", min: 1, order: 3 },
  { what: "glue", min: 1, order: 1 },
  { what: "canvas", min: 2, order: 8 },
  { what: "stick", min: 20 },
];
