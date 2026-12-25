import { GRAMS_PER_KG, GROSZ_PER_ZLOTY, isWeighed, type Kind, UNIT } from "../../shared/domain";
import { lang, t } from "../i18n";

/** Пояс того, кто работает. undefined: как на устройстве. Задаёт App до отрисовки экранов. */
let timeZone: string | undefined;
export const setTimeZone = (zone: string | null) => {
  timeZone = zone ?? undefined;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const fraction = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat(lang, {
  style: "currency",
  currency: "PLN",
  currencyDisplay: "narrowSymbol",
});

// ---------- Показ ----------

export const zl = (grosz: number) => money.format(grosz / GROSZ_PER_ZLOTY);
export const grams = (n: number) => t("unit.g", { n });
/** Круглый вес покупки: 5 кг, 900 г. */
export const weight = (g: number) =>
  g < GRAMS_PER_KG ? grams(g) : t("unit.kg", { n: fraction.format(g / GRAMS_PER_KG) });
export const pieces = (n: number) => t("unit.pcs", { n });
export const size = (x: { width_cm: number; length_cm: number }) => t("unit.size", { w: x.width_cm, l: x.length_cm });

/** Количество на складе в единицах, понятных человеку. */
export function qty(kind: Kind, n: number): string {
  const amount = fraction.format(n / UNIT[kind]);
  if (kind === "canvas" || kind === "backing") return `${amount} ${t(`u.${kind}`)}`;
  return t("unit.pcs", { n: kind === "spray" ? amount : n });
}
/** Сколько израсходовано: пряжу и клей-основу считаем в граммах, а не в мотках и банках. */
export const usedQty = (kind: Kind, n: number) => (isWeighed(kind) ? grams(n) : qty(kind, n));

/** Момент показываем в поясе пользователя. У даты без времени пояса нет, поэтому её не сдвигаем. */
export const day = (d: string) =>
  new Date(d).toLocaleDateString(lang, { timeZone: d.includes("T") ? timeZone : "UTC" });
export const dateTime = (d: string) =>
  new Date(d).toLocaleString(lang, { dateStyle: "short", timeStyle: "short", timeZone });
/** Сегодня в поясе пользователя: 2026-12-24. Шведский формат даты совпадает с нужным. */
export const today = (now = new Date()) => now.toLocaleDateString("sv-SE", { timeZone });

/** Сколько календарных дней от даты до момента, в поясе пользователя. */
export const daysUntil = (from: string, at: string) =>
  Math.round((Date.parse(today(new Date(at))) - Date.parse(from)) / DAY_MS);

// ---------- Ввод ----------

/** «12,5» → 1250 при scale = 100. Пустое или неверное число даёт NaN, сервер его не примет. */
export function num(v: string, scale = 1): number {
  const s = v.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * scale) : NaN;
}
/** Необязательное число: пустое поле не отправляем, неверное сервер отклонит. */
export const optNum = (v: string, scale = 1) => (v.trim() ? num(v, scale) : undefined);
export const grosz = (v: string) => num(v, GROSZ_PER_ZLOTY);
export const optGrosz = (v: string) => optNum(v, GROSZ_PER_ZLOTY);

/** Число для поля ввода: с запятой и без пробелов. */
export const decimal = (n: number) => String(n).replace(".", ",");
export const decimalZl = (n: number) => decimal(n / GROSZ_PER_ZLOTY);
