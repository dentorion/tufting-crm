// Формат файла «Экспорта», общий для выгрузки и загрузки.
import { GRAMS_PER_KG, GROSZ_PER_ZLOTY, isCloth, isWeighed, type Kind, UNIT } from "./domain";

export const FORMAT = "tufting-crm-export";
/** Увеличить, если меняется имя или смысл поля. Более новый файл «Импорт» не примет. */
export const FORMAT_VERSION = 1;
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

export const SCOPES = ["all", "purchases", "stock"] as const;
export type Scope = (typeof SCOPES)[number];

/** Таблицы базы для точного восстановления и как назвать их человеку. Порядок: сначала те, на которые ссылаются. */
export const TABLES = {
  users: "Пользователи",
  platforms: "Рекламные площадки",
  statuses: "Статусы ковра",
  brands: "Фирмы пряжи",
  models: "Модели пряжи",
  yarns: "Пряжа",
  materials: "Материалы",
  shops: "Магазины",
  purchases: "Закупки",
  purchase_items: "Товары закупок",
  frames: "Рамы",
  canvases: "Полотна",
  rugs: "Ковры",
  rug_photos: "Фото ковров",
  listings: "Цены на площадках",
  sales: "Продажи",
  ads: "Реклама",
  skeins: "Мотки",
  events: "История",
  yarn_usage: "Расход пряжи",
  moves: "Движение материалов",
  glue_cans: "Банки клея",
  minimums: "План закупки",
  production_plans: "План производства",
  rug_norms: "Расход на ковёр",
  rug_usage: "Расход без списания",
};
export type TableName = keyof typeof TABLES;
export const TABLE_NAMES = Object.keys(TABLES) as TableName[];
/** Появились позже первых файлов. Нет в файле: таблица пустая. */
export const ADDED_TABLES: TableName[] = ["rug_norms", "ads", "rug_usage", "rug_photos", "production_plans"];
/** Этап появился позже первых файлов. Нет в файле: добавляем его при загрузке. */
export const ADDED_STATUS = { id: "gifted", name: "Подаренные", stage: "gifted", system: 1, sort: 0 } as const;
export type TableRow = Record<string, string | number | null>;
/** Строки таблиц как в базе, во внутренних единицах. Есть только в файле «Всё». */
export type TableRows = Record<TableName, TableRow[]>;

export type Unit = "m2" | "kg" | "g" | "piece" | "skein" | "can";
export type Amount = { quantity: number; unit: Unit };

export const zloty = (grosz: number) => grosz / GROSZ_PER_ZLOTY;
export const fromZloty = (zl: number) => Math.round(zl * GROSZ_PER_ZLOTY);

/** Количество со склада или из журнала. Пряжа здесь в граммах. */
export function amount(kind: Kind, n: number): Amount {
  if (kind === "yarn") return { quantity: n, unit: "g" };
  if (kind === "glue") return { quantity: n / GRAMS_PER_KG, unit: "kg" };
  return { quantity: n / UNIT[kind], unit: isCloth(kind) ? "m2" : "piece" };
}
/** Количество в закупке и в плане: пряжа мотками, клей-основа банками. */
export const packs = (kind: Kind, n: number): Amount =>
  isWeighed(kind) ? { quantity: n, unit: kind === "yarn" ? "skein" : "can" } : amount(kind, n);
/** Обратно к packs: единицы базы. */
export const fromPacks = (kind: Kind, quantity: number) => Math.round(quantity * UNIT[kind]);

/** Сколько картинок из файла не нашлось в хранилище. */
export type LostImages = { mockups: number; photos: number };
/** Что сервер прочитал в файле, ничего не записывая. */
export type ImportCheck =
  | { scope: "all"; exportedAt: string; file: Counts; now: Counts; lost: LostImages }
  | {
      scope: "purchases";
      exportedAt: string;
      /** Сколько закупок добавится и на какую сумму в грошах. */
      added: number;
      total: number;
      /** Уже есть в приложении, их не трогаем. */
      known: number;
      /** Были со складом, а добавятся только для учёта. */
      offStock: number;
    };
/** total: сумма закупок в грошах, остальное число записей. */
export const COUNTED = ["purchases", "total", "shops", "yarns", "skeins", "frames", "rugs", "sales", "events"] as const;
export type Counts = Record<(typeof COUNTED)[number], number>;
