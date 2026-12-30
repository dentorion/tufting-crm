// Строки таблиц из schema.sql и ответ сервера. Менять вместе со схемой.
import type {
  CanvasStage,
  Kind,
  MaterialKind,
  RugStage,
  RugStep,
  ShopPlatform,
  WriteOffReason,
  UserIcon,
} from "./domain";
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
export type MaterialRow = { id: string; kind: MaterialKind; name: string };
export type Shop = {
  id: string;
  name: string;
  url: string;
  platform: ShopPlatform;
  /** Виды материалов через запятую. */
  kinds: string;
  comment: string;
};
/** off_stock: закупка только для учёта цен, на склад из неё ничего не приходит. */
export type PurchaseRow = { id: string; bought_on: string; shop_id: string | null; off_stock: number };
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
};
/** Чем закончилась работа на полотне: сняли с рамы, порвалось или списали вместе с рамой. */
export type CanvasEnd = { type: "canvas.unframe" | "canvas.tear" | "frame.remove"; at: string; user: string };
/** glue_g: сколько клея-основы уже записано на полотно. ended: пусто, пока полотно на раме. */
export type Canvas = CanvasRow & { glue_g: number; ended: CanvasEnd | null };
export type RugRow = {
  id: string;
  canvas_id: string;
  name: string;
  width_cm: number;
  length_cm: number;
  stage: RugStage;
  has_backing: number;
  scrap_backing: number;
  /** Когда приклеили ткань. По этому времени позже можно разделить банку спрея между коврами. */
  backed_at: string | null;
  listed: number;
  status_id: string | null;
};
/** Ковёр выставлен на площадке за эту цену. Действует, пока у ковра стоит listed. platform_id = null: площадку не указали. */
export type Listing = { id: string; rug_id: string; platform_id: string | null; price: number };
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
export type Skein = {
  id: string;
  yarn_id: string;
  full_g: number;
  weight_g: number;
  state: "shelf" | "rug" | "used";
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

export type Material = MaterialRow & { qty: number };
export type Rug = RugRow & { sold_price: number | null; sold_on: string | null; yarn_g: number; cost: number };
export type Purchase = PurchaseRow & { items: PurchaseItem[] };
/** Запись истории. В data лежат подробности действия для подписи: у каждого типа свои. */
export type HistoryEvent = {
  seq: number;
  at: string;
  user: string;
  type: string;
  data: EventData;
  undone: number;
  can_undo: number;
};
/** Что исправили в продаже. Площадка названием, null: не указано. */
export type SaleChange = {
  field: "price" | "sold_on" | "platform" | "fee" | "shipping" | "comment";
  from: string | number | null;
  to: string | number | null;
};
export type EventData = Partial<{
  type: string;
  kind: Kind;
  qty: number;
  price: number;
  date: string;
  number: number;
  has_backing: boolean;
  /** Разные цены на площадках. */
  prices: { name: string; price: number }[];
  changes: SaleChange[];
}> &
  Record<string, unknown>;
/** Строка журнала списаний. type — действие, которым списали. Пряжа и клей-основа в граммах. date и reason есть только у ручных. */
export type WriteOff = {
  id: string;
  seq: number;
  at: string;
  user: string;
  type: string;
  date: string | null;
  reason: WriteOffReason | null;
  comment: string;
  yarn_id: string | null;
  material_id: string | null;
  canvas_id: string | null;
  rug_id: string | null;
  qty: number;
};

/** Всё, что нужно экранам. Сервер отдаёт это целиком после каждого действия. */
export type State = {
  yarn_price_100g: number | null;
  users: User[];
  platforms: Platform[];
  statuses: Status[];
  brands: Brand[];
  models: YarnModel[];
  frames: Frame[];
  yarns: Yarn[];
  skeins: Skein[];
  materials: Material[];
  glue_cans: GlueCan[];
  shops: Shop[];
  purchases: Purchase[];
  canvases: Canvas[];
  rugs: Rug[];
  listings: Listing[];
  sales: Sale[];
  minimums: Minimum[];
  writeoffs: WriteOff[];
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
