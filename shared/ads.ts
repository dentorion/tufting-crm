// Купленная реклама: что бывает и что считается потраченным.
import { sumOf } from "./sum";

/** boost: поднятие в списке, highlight: выделение, paid: платное объявление, social: реклама в соцсетях, print: визитки и другая печать. */
export const AD_TYPES = ["boost", "highlight", "paid", "social", "print", "other"] as const;
export type AdType = (typeof AD_TYPES)[number];
export const AD_STATUSES = ["planned", "active", "finished", "cancelled"] as const;
export type AdStatus = (typeof AD_STATUSES)[number];

/** Реклама уже шла или идёт: деньги потрачены, и дата не может быть в будущем. */
export const isAdPaid = (status: AdStatus) => status === "active" || status === "finished";
/** Потрачено на рекламу, в грошах. */
export const spentOnAds = (ads: { status: AdStatus; cost: number }[]) =>
  sumOf(ads, (ad) => (isAdPaid(ad.status) ? ad.cost : 0));
