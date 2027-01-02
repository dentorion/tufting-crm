// Строки таблиц из schema.sql и ответ сервера. Менять вместе со схемой.
import type {
  CanvasStage,
  EntryStep,
  Kind,
  MaterialKind,
  RugStage,
  RugStep,
  UsageKind,
  ShopPlatform,
  WriteOffReason,
  UserIcon,
  RugKind,
  SkeinState,
} from "./domain";
import type { AdStatus, AdType } from "./ads";
import type { EventType, SpendEvent } from "./events";
import type { TableRows } from "./exchange";

export type User = { id: string; name: string; timezone: string | null; icon: UserIcon | null };
export type Platform = { id: string; name: string; removed: number };
export type Status = { id: string; name: string; stage: RugStep; system: number; sort: number };
export type Brand = { id: string; name: string };
export type YarnModel = { id: string; brand_id: string; name: string };
export type Yarn = {
  id: string;
  brand: string;
  model: string;
  /** Номер или название с этикетки. */
  color: string;
  /** Цвет словами: «синий аквамарин». Может быть пустым. */
  color_name: string;
  hex: string;
  /** Вес и длина мотка из последней закупки. Настоящий вес записан у каждого мотка. */
  skein_g: number;
  skein_m: number;
  /** Убрана из списка в «Ещё», но осталась в закупках. */
  removed: number;
};
/** service: не вещь, а обслуживание инструментов. В закупках это деньги, на складе его не бывает. */
export type MaterialRow = { id: string; kind: MaterialKind; name: string; service: number };
/** Картинка в хранилище. canvas_id: это макет полотна, rug_id: фото ковра. Оба пустые: нигде не используется. */
export type StoredImage = {
  file: string;
  bytes: number;
  saved_at: string;
  canvas_id: string | null;
  rug_id: string | null;
};
export type Shop = {
  id: string;
  name: string;
  url: string;
  platform: ShopPlatform;
  /** Виды материалов через запятую. */
  kinds: string;
  comment: string;
  /** 1: убран из списка, но остаётся в старых закупках. */
  removed: number;
};
/** off_stock: закупка только для учёта цен, на склад из неё ничего не приходит. */
export type PurchaseRow = {
  id: string;
  bought_on: string;
  shop_id: string | null;
  off_stock: number;
  comment: string;
};
export type PurchaseItem = {
  id: string;
  purchase_id: string;
  yarn_id: string | null;
  material_id: string | null;
  /** Пряжа в мотках, клей-основа в банках, остальное в единицах склада. */
  qty: number;
  total: number;
  /** Вес клея в одной банке без тары. Только у клея-основы. */
  can_g: number | null;
  /** Вес мотка в этой закупке. Только у пряжи. */
  skein_g: number | null;
};
type Size = { width_cm: number; length_cm: number; work_w_cm: number; work_l_cm: number };
export type Frame = Size & { id: string; name: string; removed: number };
export type CanvasRow = Size & {
  id: string;
  frame_id: string;
  number: number;
  stretched_on: string;
  stage: CanvasStage;
  mockup: string | null;
  /** 1: картинку при загрузке отзеркалили. null: неизвестно. */
  mockup_mirrored: number | null;
  /** Клей по норме, если его вес не записали. null: записан или ещё не снято с рамы. */
  glue_cost: number | null;
  /** Банка спрея по норме. null: полотно ещё на раме или цены не было. */
  spray_cost: number | null;
};
/** Чем закончилась работа на полотне: сняли с рамы, порвалось или списали вместе с рамой. */
export type CanvasEnd = {
  type: Extract<EventType, "canvas.unframe" | "canvas.tear" | "frame.remove">;
  at: string;
  user: string;
};
/** glue_g: сколько клея-основы уже записано на полотно. ended: пусто, пока полотно на раме. */
export type Canvas = CanvasRow & { glue_g: number; ended: CanvasEnd | null };
export type RugRow = {
  id: string;
  /** null: ковёр внесли сразу на склад. Только у такого размер может быть пустым. */
  canvas_id: string | null;
  name: string;
  width_cm: number | null;
  length_cm: number | null;
  stage: RugStage;
  has_backing: number;
  scrap_backing: number;
  /** Когда приклеили ткань. */
  backed_at: string | null;
  listed: number;
  status_id: string | null;
  gifted_on: string | null;
  gift_comment: string;
  /** Когда оставили себе. Этап у такого ковра scrapped: он списан и в подсчётах не участвует. */
  home_on: string | null;
  home_comment: string;
  /** Себестоимость по памяти. null: не указана. */
  own_cost: number | null;
  /** Площадь по макету, см². null: не считали. */
  area_cm2: number | null;
  /** Цвета с макета: список MockupColor строкой JSON. null: не считали. */
  colors: string | null;
  /** Где он на макете: список SpotMark строкой JSON. null: неизвестно. */
  spots: string | null;
};
/** Что ушло на готовый ковёр, без списания со склада. Заполнено одно из двух: yarn_id или kind. */
export type RugUsage = {
  id: string;
  rug_id: string;
  yarn_id: string | null;
  kind: UsageKind | null;
  qty: number;
  /** Стоимость строки, закреплённая в день priced_on. Оба null: цены тогда не было. */
  cost: number | null;
  priced_on: string | null;
};
/** Ковёр выставлен на площадке за эту цену. Действует, пока у ковра стоит listed. null: площадку или цену не указали. */
export type Listing = { id: string; rug_id: string; platform_id: string | null; price: number | null };
export type Sale = {
  id: string;
  rug_id: string;
  price: number;
  sold_on: string;
  platform: string | null;
  fee: number | null;
  shipping: number | null;
  comment: string;
  returned_on: string | null;
  return_comment: string;
};
/** Купленная реклама. rug_id пустой: общая или ковра в приложении нет (не вносили, удалили), тогда его название в rug_name.
 *  У привязанной rug_name хранит то, что было вписано раньше: оно вернётся, если ковёр отвязать. */
export type Ad = {
  id: string;
  rug_id: string | null;
  rug_name: string;
  platform_id: string | null;
  type: AdType;
  status: AdStatus;
  date: string;
  days: number | null;
  cost: number;
  comment: string;
};
export type Skein = {
  id: string;
  yarn_id: string;
  full_g: number;
  weight_g: number;
  state: SkeinState;
  rug_id: string | null;
};
export type SkeinRow = Skein & { item_id: string | null; cost: number };
/** Банка клея-основы. tare_g: вес пустой банки, известен после первого взвешивания. */
export type GlueCan = {
  id: string;
  material_id: string;
  item_id: string | null;
  full_g: number;
  left_g: number;
  tare_g: number | null;
};
export type YarnUsage = {
  id: string;
  skein_id: string;
  rug_id: string | null;
  grams: number;
  cost: number;
  seq: number | null;
};
export type Move = {
  id: string;
  material_id: string;
  qty: number;
  cost: number;
  canvas_id: string | null;
  rug_id: string | null;
  item_id: string | null;
  seq: number | null;
};
export type Minimum = {
  id: string;
  yarn_id: string | null;
  material_id: string | null;
  min_qty: number;
  order_qty: number | null;
};
/** К какой дате сделать ковёр. due: «2027-05-15» или только месяц «2027-05». */
export type ProductionPlan = {
  id: string;
  /** Событие, к которому нужен ковёр. */
  title: string;
  due: string;
  /** Какой ковёр сделать. */
  comment: string;
  /** За сколько дней до срока начинать. */
  lead_days: number;
  /** У ежегодного пусто: после «Сделано» его срок переходит на следующий год. */
  done_on: string | null;
  /** 1: повторять каждый год. */
  yearly: number;
};
/** Примерный расход на ковёр 80 × 80 см. id: вид материала. qty в единицах склада, пряжа и клей-основа в граммах. */
export type RugNorm = { id: RugKind; qty: number };

/** value: сколько стоит остаток, в грошах. */
export type Material = MaterialRow & { qty: number; value: number };
export type Rug = RugRow & {
  sold_price: number | null;
  sold_on: string | null;
  yarn_g: number;
  cost: number;
  /** Имя файла с фото. */
  photo: string | null;
  /** Когда отметили готовым. null: ещё не готов или внесли уже готовым. */
  finished_at: string | null;
  /** Когда выставили на продажу. null: не продаётся или внесли уже выставленным. */
  listed_at: string | null;
};
export type Purchase = PurchaseRow & { items: PurchaseItem[] };
/** Запись истории. В data лежат подробности действия для подписи: у каждого типа свои. */
export type HistoryEvent = {
  seq: number;
  at: string;
  user: string;
  type: EventType;
  data: EventData;
  undone: number;
  can_undo: number;
};
/** Часть истории, новые сверху. total: сколько всего подходит под отбор. */
export type EventsPage = { events: HistoryEvent[]; total: number };
/** Что исправили в продаже, закупке или цвете пряжи. Площадка названием, null: не указано. */
/** Что в пряже правит человек. */
type YarnColor = Pick<Yarn, "color" | "color_name" | "hex">;
export type FieldChange = {
  field: "price" | "sold_on" | "platform" | "fee" | "shipping" | "comment" | keyof YarnColor;
  from: string | number | null;
  to: string | number | null;
};
export type EventData = Partial<{
  type: EventType;
  kind: Kind;
  qty: number;
  price: number;
  date: string;
  number: number;
  has_backing: boolean;
  /** Новая площадь ковра, null: снова по габаритам. */
  area_cm2: number | null;
  /** Во сколько оценили найденное при пересчёте. */
  cost: number;
  /** Разные цены на площадках. */
  prices: { name: string; price: number | null }[];
  /** Каким внесли ковёр. */
  step: EntryStep;
  changes: FieldChange[];
  /** Куплено обслуживание: количества у него нет. */
  service: boolean;
  ad_status: { from: AdStatus; to: AdStatus };
  /** Изменённый расход на ковёр. null: очистили. */
  norms: { kind: Kind; qty: number | null }[];
  /** Себестоимость по памяти. */
  own_cost: number;
  /** Срок плана: дата или месяц. */
  due: string;
  /** Следующий срок ежегодного плана. */
  next: string;
}> &
  Record<string, unknown>;
/** Строка журнала списаний. type — действие, которым списали. Пряжа и клей-основа в граммах. date и reason есть только у ручных. */
export type WriteOff = {
  id: string;
  seq: number;
  at: string;
  user: string;
  type: SpendEvent;
  date: string | null;
  reason: WriteOffReason | null;
  comment: string;
  yarn_id: string | null;
  material_id: string | null;
  canvas_id: string | null;
  rug_id: string | null;
  qty: number;
  /** Сколько стоило списанное, в грошах. */
  cost: number;
};

/** Кто и каким действием забрал ковёр домой. День и комментарий лежат в самом ковре. */
type HomeUse = { rug_id: string; seq: number; user: string };

/** Всё, что нужно экранам. Сервер отдаёт это целиком после каждого действия. */
export type State = {
  users: User[];
  platforms: Platform[];
  statuses: Status[];
  brands: Brand[];
  models: YarnModel[];
  frames: Frame[];
  yarns: Yarn[];
  /** Без закончившихся. value: сколько стоит то, что осталось в мотке. */
  skeins: (Skein & { value: number })[];
  materials: Material[];
  glue_cans: GlueCan[];
  shops: Shop[];
  purchases: Purchase[];
  canvases: Canvas[];
  rugs: Rug[];
  listings: Listing[];
  sales: Sale[];
  ads: Ad[];
  minimums: Minimum[];
  production_plans: ProductionPlan[];
  rug_norms: RugNorm[];
  rug_usage: RugUsage[];
  writeoffs: WriteOff[];
  /** Начатые мотки, внесённые мимо закупок. */
  found: { at: string; cost: number }[];
  home_uses: HomeUse[];
  /** Последние события. Старые отдаёт /api/events. */
  events: HistoryEvent[];
  /** Сколько событий всего. */
  events_total: number;
};

/** Изменение ковра или закупки. before: прежние значения изменённых полей, null: запись создали. */
export type RowChange = {
  source: "rugs" | "purchases";
  id: string;
  at: string;
  user: string;
  before: Partial<RugRow> | null;
};
/** Всё, из чего собирается экспорт. В отличие от State здесь и закончившиеся мотки и банки, и вся история. */
export type ExportSource = {
  state: State;
  tables: TableRows;
  events: HistoryEvent[];
  /** Новые сверху. */
  changes: RowChange[];
};
