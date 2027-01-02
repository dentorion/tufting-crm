// Названия всего, что попадает в историю. Одно имя это и адрес запроса, и тип события, и ключ надписи «ev.<имя>».

/** Действия, которые отправляет экран. Для каждого на сервере есть функция в worker/actions. */
const ACTIONS = [
  ...["item.add", "item.edit", "item.remove", "purchase.edit", "shop.add", "shop.edit", "shop.remove"],
  ...["yarn.add_open", "stock.writeoff", "stock.recount", "spray.empty"],
  ...["plan.add", "plan.edit", "plan.remove", "norms.save"],
  ...["production.add", "production.edit", "production.done", "production.reopen", "production.remove"],
  ...["frame.add", "frame.edit", "frame.remove"],
  ...["canvas.stretch", "canvas.mockup_remove", "canvas.areas", "canvas.glue", "canvas.unframe", "canvas.tear"],
  ...["skein.take", "skein.back", "skein.return"],
  ...["rug.add", "rug.edit", "rug.remove", "rug.status", "rug.shear", "rug.spoil", "rug.finish", "rug.back"],
  ...["rug.list", "rug.relist", "rug.unlist", "rug.sell", "rug.return", "sale.edit"],
  ...["rug.photo_remove", "images.remove"],
  ...["rug.enter", "rug.gift", "gift.edit", "rug.home", "home.return"],
  ...["usage.save", "usage.remove"],
  ...["ad.add", "ad.edit", "ad.status", "ad.link", "ad.unlink", "ad.remove"],
  ...["platform.add", "platform.edit", "platform.remove"],
  ...["status.add", "status.edit", "status.move", "status.remove"],
  ...["brand.add", "brand.edit", "brand.remove", "model.add", "model.edit", "model.remove"],
  ...["color.add", "color.edit", "color.remove"],
] as const;
export type ActionType = (typeof ACTIONS)[number];
export const isAction = (type: string): type is ActionType => (ACTIONS as readonly string[]).includes(type);

/** skein.adjust: так до «Пересчёта» исправляли вес мотка, в старых записях он остался. */
export type EventType =
  | ActionType
  | "canvas.mockup"
  | "rug.photo_add"
  | "rug.photo_replace"
  | "import.purchases"
  | "import.all"
  | "skein.adjust"
  | "undo";

/** События, после которых на складе становится меньше. Они попадают в «Списания». */
export type SpendEvent = Extract<
  EventType,
  | "canvas.stretch"
  | "canvas.glue"
  | "canvas.unframe"
  | "spray.empty"
  | "skein.back"
  | "skein.return"
  | "rug.finish"
  | "rug.back"
  | "rug.sell"
  | "rug.gift"
  | "rug.home"
  | "stock.writeoff"
  | "stock.recount"
  | "skein.adjust"
>;
