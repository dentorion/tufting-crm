import { ENTRY_STEPS, isEnteredInStock, MAX_LENGTH, stepOf } from "../../shared/domain";
import type { Listing, RugRow, Sale, FieldChange } from "../../shared/types";
import { must } from "../errors";
import { bad, date, type Input, int, oneOf, optionalInt, optionalText } from "../input";
import type { Tx } from "../tx";
import { moveRug } from "../workshop";
import { enteredInput, lastBacking } from "./rugs";
import { addPlatform } from "./settings";
import type { ActionGroup } from "./types";

const MAX_PLATFORMS = 50;

export async function activePlatform(tx: Tx, id: unknown): Promise<string> {
  const platform = await tx.get("platforms", id);
  must(!platform.removed, "not_found");
  return platform.id;
}

type ListedRug = Pick<RugRow, "id" | "name" | "listed">;
/** Площадки с ценами из окна: можно без цены, без площадки и без обеих. Если площадок ещё нет, заводим первую. */
async function placesInput(tx: Tx, rug: ListedRug, p: Input, old: Listing[]): Promise<Place[]> {
  if (p.new_platform) return [{ ...(await addPlatform(tx, p.new_platform)), price: optionalInt(p.price, 0) }];
  if (!Array.isArray(p.places)) return bad();
  const places: Place[] = [];
  for (const x of p.places.slice(0, MAX_PLATFORMS)) {
    if (x?.platform_id === null) {
      if (p.places.length > 1) bad();
      const price = optionalInt(x.price, 0);
      return price === null ? [] : [{ id: null, name: "", price }];
    }
    const platform = await tx.get("platforms", x?.platform_id);
    if (places.some((y) => y.id === platform.id)) bad();
    // Площадку убрали из списка, а ковёр на ней уже стоит: такую оставить можно.
    must(!platform.removed || (rug.listed && old.some((y) => y.platform_id === platform.id)), "not_found");
    places.push({ id: platform.id, name: platform.name, price: optionalInt(x.price, 0) });
  }
  return places;
}
type Place = { id: string | null; name: string; price: number | null };

/** Записывает, где и за сколько выставлен ковёр. Возвращает подробности для истории. */
async function saveListings(tx: Tx, rug: ListedRug, p: Input) {
  const old = await tx.all("listings", { rug_id: rug.id });
  const places = await placesInput(tx, rug, p, old);
  for (const x of old) if (!places.some((y) => y.id === x.platform_id)) await tx.remove("listings", x.id);
  for (const { id, price } of places) {
    const known = old.find((x) => x.platform_id === id);
    if (!known) tx.insert("listings", { rug_id: rug.id, platform_id: id, price });
    else if (known.price !== price) tx.update("listings", known, { price });
  }
  const price = places[0]?.price ?? null;
  return places.every((x) => x.price === price)
    ? { rug: rug.name, price: price ?? undefined, platforms: places.map((x) => x.name).join(", ") }
    : { rug: rug.name, prices: places.map(({ name, price }) => ({ name, price })) };
}

/** Поля продажи: одинаковы, когда ковёр продают и когда продажу правят. */
async function saleInput(tx: Tx, p: Input, old?: Sale) {
  const isSame = old && p.platform === old.platform;
  return {
    price: int(p.price, 0),
    sold_on: date(p.date),
    platform: isSame ? old.platform : p.platform ? await activePlatform(tx, p.platform) : null,
    fee: optionalInt(p.fee, 0),
    shipping: optionalInt(p.shipping, 0),
    comment: optionalText(p.comment, MAX_LENGTH.comment),
  };
}

const giftInput = (p: Input) => ({
  gifted_on: p.date ? date(p.date) : null,
  gift_comment: optionalText(p.comment, MAX_LENGTH.comment),
});

export const saleActions = {
  /** Ковёр, который сделали до приложения: сразу на склад, без рамы, полотна и расхода.
   *  Ткань, которая на нём уже есть, со склада не списываем. */
  async "rug.enter"(tx, p) {
    const step = oneOf(p.step, ENTRY_STEPS),
      isListed = step === "listed",
      isInStock = isEnteredInStock(step),
      row = enteredInput(p);
    must(!isInStock || typeof p.has_backing === "boolean", "choose_backing");
    const id = tx.insert("rugs", {
      ...{ canvas_id: null, ...row, stage: isListed ? "ready" : step, listed: isListed ? 1 : 0 },
      ...((isInStock || step === "wait_shear") && { has_backing: p.has_backing === true ? 1 : 0 }),
      ...(step === "gifted" && giftInput(p)),
    });
    if (isListed) return { ...(await saveListings(tx, { id, name: row.name, listed: 0 }, p)), step };
    if (step !== "sold") return { rug: row.name, step };
    const sale = await saleInput(tx, p);
    tx.insert("sales", { rug_id: id, ...sale });
    return { rug: row.name, step, price: sale.price };
  },

  async "rug.list"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && !rug.listed, "wrong_stage");
    const listed = await saveListings(tx, rug, p);
    moveRug(tx, rug, { listed: 1 });
    return listed;
  },

  /** Другие цены или площадки у ковра, который уже в продаже. */
  async "rug.relist"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && rug.listed, "wrong_stage");
    return saveListings(tx, rug, p);
  },

  async "rug.unlist"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && rug.listed, "wrong_stage");
    moveRug(tx, rug, { listed: 0 });
    return { rug: rug.name };
  },

  /** Куплен и отправлен. Если ткани на ковре нет, нужно ответить: приклеили перед отправкой или отправили так. */
  async "rug.sell"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready", "wrong_stage");
    const backed = await lastBacking(tx, p, rug);
    const sale = await saleInput(tx, p);
    tx.insert("sales", { rug_id: rug.id, ...sale });
    moveRug(tx, rug, { stage: "sold", listed: 0, ...backed });
    return { rug: rug.name, price: sale.price };
  },

  async "rug.gift"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready", "wrong_stage");
    moveRug(tx, rug, { stage: "gifted", listed: 0, ...giftInput(p), ...(await lastBacking(tx, p, rug)) });
    return { rug: rug.name };
  },

  async "gift.edit"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "gifted", "wrong_stage");
    tx.update("rugs", rug, giftInput(p));
    return { rug: rug.name };
  },

  /** Готовый ковёр оставили себе: он списан, но его расход и реклама остаются. Номер ковра в событии нужен журналу списаний. */
  async "rug.home"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(stepOf(rug) === "ready", "wrong_stage");
    const home = { home_on: date(p.date), home_comment: optionalText(p.comment, MAX_LENGTH.comment) };
    moveRug(tx, rug, { stage: "scrapped", ...home, ...(await lastBacking(tx, p, rug)) });
    return { rug: rug.name, rug_id: rug.id };
  },

  async "home.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.home_on, "wrong_stage");
    moveRug(tx, rug, { stage: "ready", home_on: null, home_comment: "" });
    return { rug: rug.name };
  },

  /** Исправление продажи. Возвращённую не трогаем: она уже закрыта. */
  async "sale.edit"(tx, p) {
    const sale = await tx.get("sales", p.sale_id);
    must(!sale.returned_on, "wrong_stage");
    const rug = await tx.get("rugs", sale.rug_id),
      next = await saleInput(tx, p, sale);
    const nameOf = async (id: string | null) => id && (await tx.get("platforms", id)).name;
    const changes: FieldChange[] = [];
    for (const field of ["price", "sold_on", "platform", "fee", "shipping", "comment"] as const) {
      const [from, to] = [sale[field], next[field]];
      if (from === to) continue;
      const isPlatform = field === "platform";
      changes.push({
        field,
        from: isPlatform ? await nameOf(sale.platform) : from,
        to: isPlatform ? await nameOf(next.platform) : to,
      });
    }
    tx.update("sales", sale, next);
    return { rug: rug.name, changes };
  },

  /** Возврат: продажа остаётся в истории, ковёр снова на складе. */
  async "rug.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "sold", "wrong_stage");
    const sale = await tx.db
      .prepare("SELECT * FROM sales WHERE rug_id = ? AND returned_on IS NULL")
      .bind(rug.id)
      .first<Sale>();
    must(sale, "not_found");
    const returned_on = date(p.date);
    must(returned_on >= sale.sold_on, "return_too_early");
    tx.update("sales", sale, { returned_on, return_comment: optionalText(p.comment, MAX_LENGTH.comment) });
    moveRug(tx, rug, { stage: "ready" });
    return { rug: rug.name, price: sale.price };
  },
} satisfies ActionGroup;
