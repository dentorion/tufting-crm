import { GRAMS_PER_KG, GROSZ_PER_ZLOTY, isCloth, isWeighed, type Kind, UNIT } from "../../shared/domain";
import { lang, t } from "../i18n";

/** Пояс того, кто работает. undefined: как на устройстве. Задаёт App до отрисовки экранов. */
let timeZone: string | undefined;
export const setTimeZone = (zone: string | null) => {
  timeZone = zone ?? undefined;
};

export const DAY_MS = 24 * 60 * 60 * 1000;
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
const BYTES_PER_KB = 1024;
const fileFraction = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
/** Размер файла: 640 КБ, 1,2 МБ. */
export function fileSize(bytes: number): string {
  const kb = Math.ceil(bytes / BYTES_PER_KB);
  return kb < BYTES_PER_KB
    ? t("unit.kb", { n: kb })
    : t("unit.mb", { n: fileFraction.format(bytes / BYTES_PER_KB ** 2) });
}
export const pieces = (n: number) => t("unit.pcs", { n });
/** «80 × 80 см». Размера не знаем: пусто. */
export const size = (x: { width_cm: number | null; length_cm: number | null }) =>
  x.width_cm === null || x.length_cm === null ? "" : t("unit.size", { w: x.width_cm, l: x.length_cm });

/** «1 413 см²». */
export const area = (cm2: number) => t("unit.cm2", { n: fraction.format(cm2) });
/** «ткани и баллона». */
export const listOf = (words: string[]) => new Intl.ListFormat("ru").format(words);

/** Количество на складе в единицах, понятных человеку. */
export function qty(kind: Kind, n: number): string {
  const amount = fraction.format(n / UNIT[kind]);
  if (isCloth(kind)) return `${amount} ${t(`u.${kind}`)}`;
  return t("unit.pcs", { n: kind === "spray" ? amount : n });
}
/** Сколько израсходовано: пряжу и клей-основу считаем в граммах, а не в мотках и банках. */
export const usedQty = (kind: Kind, n: number) => (isWeighed(kind) ? grams(n) : qty(kind, n));

/** Сколько купили, для цен: клей в килограммах, потому что банки бывают разные. */
export const boughtAmount = (kind: Kind, n: number) => (kind === "glue" ? weight(n) : qty(kind, n));

/** Знак разницы перед числом без знака. */
export const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
/** «≈ −12,00 zł»: знак только у минуса. isApprox: посчитано примерно. */
export const aboutZl = (grosz: number, isApprox = false) =>
  (isApprox ? "≈ " : "") + (grosz < 0 ? signedZl(grosz) : zl(grosz));
/** «+12,00 zł» и «−12,00 zł». */
export const signedZl = (grosz: number) => sign(grosz) + zl(Math.abs(grosz));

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

/** «12,5» → 1250 при scale = 100. Пустое или неверное число даёт NaN, сервер его не примет.
 *  Лишние знаки округляются: весы показывают и десятые грамма. Где округлять нельзя, есть exact. */
export function num(v: string, scale = 1): number {
  const s = v.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * scale) : NaN;
}
/** Деньги и счёт штуками. «1,5 мотка» и «1,234 zł» это опечатка, а не 2 мотка и 1,23 zł: такое число не принимаем. */
export function exact(v: string, scale = 1): number {
  const decimals = /[.,](\d*?)0*$/.exec(v.trim())?.[1].length ?? 0;
  return 10 ** decimals <= scale ? num(v, scale) : NaN;
}
/** Поле целого числа: граммы, штуки, сантиметры. */
export const WHOLE = 1;
/** Ввод в поле числа. scale: сколько целых единиц базы в одной введённой, от него зависит, сколько знаков после запятой.
 *  Убирает пробелы и злотые: «1 200,50 zł». null: это не число для такого поля, и «12,5» не превратится в 125. */
export function typedNumber(text: string, scale: number): string | null {
  const s = text.replace(/\s/g, "").replace(/(zł|pln)$/i, ""),
    parts = /^\d*(?:[.,](\d*))?$/.exec(s),
    isWhole = scale === WHOLE && /[.,]/.test(s);
  return parts && !isWhole && 10 ** (parts[1] ?? "").length <= scale ? s : null;
}
/** Необязательное число: пустое поле не отправляем, неверное сервер отклонит. */
export const optExact = (v: string, scale = 1) => (v.trim() ? exact(v, scale) : undefined);
export const grosz = (v: string) => exact(v, GROSZ_PER_ZLOTY);
export const optGrosz = (v: string) => optExact(v, GROSZ_PER_ZLOTY);

/** Число для поля ввода: с запятой и без пробелов. */
export const decimal = (n: number) => String(n).replace(".", ",");
/** Гроши двумя цифрами, как везде: «350,50», а целая сумма без них. */
export const decimalZl = (n: number) =>
  n % GROSZ_PER_ZLOTY ? (n / GROSZ_PER_ZLOTY).toFixed(2).replace(".", ",") : decimal(n / GROSZ_PER_ZLOTY);
