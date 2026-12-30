import type { PriceLine } from "../../../shared/prices";
import { monthTicks, priceTicks, yearStarts } from "../../lib/axis";
import { yearOf } from "../../lib/period";

/** Место на диаграмме меряем в процентах её ширины и высоты. */
export const MIDDLE = 50;
const FULL = 100;

/** Где на диаграмме стоят даты и цены и что подписано под ней. */
export function chartScale(lines: PriceLine[]) {
  const points = lines.flatMap((l) => l.points),
    dates = [...new Set(points.map((p) => p.date))].sort(),
    [first, last] = [dates[0], dates.at(-1)!];
  const prices = points.map((p) => p.price),
    ticks = priceTicks(Math.min(...prices), Math.max(...prices)),
    [low, high] = [ticks[0], ticks.at(-1)!];
  const time = Date.parse(last) - Date.parse(first),
    x = (date: string) => (time ? ((Date.parse(date) - Date.parse(first)) / time) * FULL : MIDDLE),
    y = (price: number) => ((high - price) / (high - low)) * FULL;
  const newYears = yearStarts(first, last),
    /** Участки годов. Пусто, если всё внутри одного года. */
    years = newYears.length
      ? [first, ...newYears].map((d, i) => ({ year: yearOf(d), from: x(d), to: x(newYears[i] ?? last) }))
      : [];
  /** Подписи месяцев, если годов нет. Нет и месяцев: подписываем крайние даты. */
  const months = years.length ? [] : monthTicks(first, last),
    edges = years.length || months.length ? [] : [...new Set([first, last])];
  return { dates, last, ticks, x, y, newYears, years, months, edges };
}
export type ChartScale = ReturnType<typeof chartScale>;
