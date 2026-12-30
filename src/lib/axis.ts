// Деления осей диаграммы: круглые и немного.
import { yearOf } from "./period";

const MAX_PRICES = 4;
/** Подписи месяцев длинные, на телефоне больше не помещается. */
const MAX_MONTHS = 3;
const PRICE_STEPS = [10, 25, 50, 100, 200, 500, 1000, 2000, 5000, 10_000];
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
  const months: string[] = [];
  const at = new Date(`${from.slice(0, 7)}-01`);
  for (; at.toISOString().slice(0, 10) <= to; at.setUTCMonth(at.getUTCMonth() + 1))
    if (at.toISOString().slice(0, 10) >= from) months.push(at.toISOString().slice(0, 10));
  const monthNumber = (d: string) => Number(yearOf(d)) * 12 + Number(d.slice(5, 7)) - 1;
  const list = MONTH_STEPS.map((step) => months.filter((d) => monthNumber(d) % step === 0)).find(
    (x) => x.length <= MAX_MONTHS,
  );
  return list && list.length > 1 ? list : [];
}
