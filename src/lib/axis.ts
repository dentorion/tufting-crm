// Деления осей диаграммы: круглые и немного.
import { dayOf, monthOf, yearOf } from "./period";

const MAX_PRICES = 4;
/** Подписи месяцев длинные, на телефоне больше не помещается. */
const MAX_MONTHS = 3;
const PRICE_STEPS = [10, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000, 200_000, 500_000];
const MONTH_STEPS = [1, 2, 3, 6];

/** Круглые цены в грошах, между которыми помещаются все данные. */
export function priceTicks(min: number, max: number): number[] {
  const ticksBy = (step: number) => {
    const from = Math.floor(min / step) * step,
      to = Math.max(Math.ceil(max / step) * step, from + step);
    return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  };
  return PRICE_STEPS.map(ticksBy).find((x) => x.length <= MAX_PRICES) ?? ticksBy(max);
}

/** Первые января между датами: здесь один год сменяется другим. */
export function yearStarts(from: string, to: string): string[] {
  const year = Number(yearOf(from));
  return Array.from({ length: Number(yearOf(to)) - year }, (_, i) => `${year + i + 1}-01-01`);
}

/** Первые числа месяцев между датами одного года. Пусто, если за это время начался только один месяц или ни одного. */
export function monthTicks(from: string, to: string): string[] {
  const months: string[] = [],
    at = new Date(`${monthOf(from)}-01`);
  for (; dayOf(at.toISOString()) <= to; at.setUTCMonth(at.getUTCMonth() + 1)) {
    const day = dayOf(at.toISOString());
    if (day >= from) months.push(day);
  }
  // Январь с номером 0: он подходит к любому шагу.
  const monthNumber = (d: string) => new Date(d).getUTCMonth();
  const list = MONTH_STEPS.map((step) => months.filter((d) => monthNumber(d) % step === 0)).find(
    (x) => x.length <= MAX_MONTHS,
  );
  return list && list.length > 1 ? list : [];
}
