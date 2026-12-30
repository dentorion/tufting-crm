import { AD_STATUSES, AD_TYPES, type AdStatus, isAdPaid } from "../../shared/ads";
import { isFinished, MAX_LENGTH } from "../../shared/domain";
import type { Ad } from "../../shared/types";
import { must } from "../errors";
import { date, type Input, int, oneOf, optionalInt, optionalText, optionalTitle } from "../input";
import type { Tx } from "../tx";
import { activePlatform } from "./sales";
import type { ActionGroup } from "./types";

/** Самый ранний пояс уходит вперёд на 14 часов: «сегодня» у человека не позже этого дня. */
const EARLIEST_ZONE_MS = 14 * 60 * 60 * 1000;
function mustHaveStarted(status: AdStatus, day: string) {
  const latestToday = new Date(Date.now() + EARLIEST_ZONE_MS).toISOString();
  must(!isAdPaid(status) || latestToday.slice(0, day.length) >= day, "ad_future");
}

/** Ковёр из приложения или только его название. Нет ни того, ни другого: реклама общая. */
async function rugInput(tx: Tx, p: Input, old?: Ad): Promise<Pick<Ad, "rug_id" | "rug_name">> {
  if (p.rug_id === null) return { rug_id: null, rug_name: optionalTitle(p.rug_name, MAX_LENGTH.name) };
  return { rug_id: (await tx.get("rugs", p.rug_id)).id, rug_name: old?.rug_name ?? "" };
}

/** null: без площадки. Площадку могли убрать из списка: в старой записи она остаётся. */
async function platformInput(tx: Tx, id: unknown, old?: Ad): Promise<string | null> {
  if (id === null) return null;
  return old && id === old.platform_id ? old.platform_id : activePlatform(tx, id);
}

async function adInput(tx: Tx, p: Input, old?: Ad): Promise<Omit<Ad, "id">> {
  const status = oneOf(p.status, AD_STATUSES),
    day = date(p.date);
  mustHaveStarted(status, day);
  return {
    ...(await rugInput(tx, p, old)),
    platform_id: await platformInput(tx, p.platform_id, old),
    type: oneOf(p.type, AD_TYPES),
    status,
    date: day,
    days: optionalInt(p.days, 1),
    cost: int(p.cost, 0),
    comment: optionalText(p.comment, MAX_LENGTH.comment),
  };
}

/** О какой рекламе запись в истории. */
async function about(tx: Tx, ad: Omit<Ad, "id">) {
  return {
    rug: ad.rug_id ? (await tx.get("rugs", ad.rug_id)).name : ad.rug_name,
    platform: ad.platform_id && (await tx.get("platforms", ad.platform_id)).name,
    price: ad.cost,
  };
}

export const adActions = {
  async "ad.add"(tx, p) {
    const row = await adInput(tx, p);
    tx.insert("ads", row);
    return about(tx, row);
  },

  async "ad.edit"(tx, p) {
    const ad = await tx.get("ads", p.ad_id),
      row = await adInput(tx, p, ad);
    tx.update("ads", ad, row);
    return about(tx, row);
  },

  async "ad.status"(tx, p) {
    const ad = await tx.get("ads", p.ad_id),
      status = oneOf(p.status, AD_STATUSES);
    mustHaveStarted(status, ad.date);
    tx.update("ads", ad, { status });
    return { ...(await about(tx, ad)), ad_status: { from: ad.status, to: status } };
  },

  /** Указать ковёр из приложения. Вписанное раньше название остаётся в записи. */
  async "ad.link"(tx, p) {
    const ad = await tx.get("ads", p.ad_id),
      rug = await tx.get("rugs", p.rug_id);
    must(isFinished(rug), "wrong_stage");
    tx.update("ads", ad, { rug_id: rug.id });
    return about(tx, { ...ad, rug_id: rug.id });
  },

  async "ad.unlink"(tx, p) {
    const ad = await tx.get("ads", p.ad_id);
    must(ad.rug_id, "wrong_stage");
    tx.update("ads", ad, { rug_id: null });
    return about(tx, ad);
  },

  async "ad.remove"(tx, p) {
    const ad = await tx.get("ads", p.ad_id);
    await tx.remove("ads", ad.id);
    return about(tx, ad);
  },
} satisfies ActionGroup;
