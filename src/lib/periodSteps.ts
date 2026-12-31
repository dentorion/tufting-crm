// Соседние периоды, сравнение с прошлым и деление на части: всё, что нужно рапорту. Как период записан, описано в period.ts.
import { addDays } from "../../shared/days";
import { dayOf, daysOf, monthOf, type PeriodKind, periodKind, quarterOf, rangeOf, yearOf } from "./period";
import { DAY_MS } from "./format";

type Calendar = Exclude<PeriodKind, "all" | "range">;
const MONTHS: Record<Calendar, number> = { month: 1, quarter: 3, year: 12 };
/** Больше столбиков на телефоне слипаются. */
const MAX_PARTS = 12;

/** Месяц, квартал или год, в который попадает день. */
export const periodAt = (kind: Calendar, day: string) =>
  kind === "year" ? yearOf(day) : kind === "month" ? monthOf(day) : quarterOf(day);

/** Тот же день через n месяцев. Если там нет такого числа, последний день месяца: 31 марта → 28 февраля. */
function shiftMonths(day: string, n: number): string {
  const [year, month, date] = day.split("-").map(Number),
    last = new Date(Date.UTC(year, month + n, 0));
  return dayOf(new Date(Date.UTC(year, month - 1 + n, Math.min(date, last.getUTCDate()))).toISOString());
}

/** Сдвигает день на столько же, на сколько период отстоит от соседнего. null: соседних периодов нет. */
function shifter(period: string): ((day: string, step: number) => string) | null {
  const kind = periodKind(period);
  if (kind === "all") return null;
  if (kind !== "range") return (day, step) => shiftMonths(day, step * MONTHS[kind]);
  const { from, to } = daysOf(period);
  if (!from || !to || from > to) return null;
  const length = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  return (day, step) => addDays(day, step * length);
}

/** Соседний период: step −1 прошлый, 1 следующий. */
export function neighbour(period: string, step: 1 | -1): string | null {
  const shift = shifter(period),
    kind = periodKind(period);
  if (!shift || kind === "all") return null;
  const { from, to } = daysOf(period);
  return kind === "range" ? rangeOf(shift(from, step), shift(to, step)) : periodAt(kind, shift(from, step));
}

/** С чем сравнивать. Период ещё идёт: с той же частью прошлого, иначе новый всегда проигрывал бы. */
export function previousOf(period: string, today: string): { period: string; isPart: boolean } | null {
  const shift = shifter(period),
    previous = neighbour(period, -1),
    { from, to } = daysOf(period);
  if (!shift || !previous || from > today) return null;
  return today < to
    ? { period: rangeOf(daysOf(previous).from, shift(today, -1)), isPart: true }
    : { period: previous, isPart: false };
}

/** Столбик диаграммы. unit: месяц, квартал или год, period: его часть внутри выбранного периода. */
export type Part = { unit: string; period: string };
/** Делит период на месяцы, а длинный на кварталы или годы. first и last: крайние дни записей, для периода без границ.
 *  Пусто, если делить не на что: всё внутри одного месяца. */
export function partsOf(period: string, first: string, last: string): Part[] {
  const kind = periodKind(period);
  if (kind === "month") return [];
  const bounds = daysOf(period),
    isLoose = kind === "all" || kind === "range",
    from = isLoose && bounds.from < first ? first : bounds.from,
    to = isLoose && (!bounds.to || bounds.to > last) ? last : bounds.to;
  if (!from || !to || from > to) return [];
  const split = (unit: Calendar) => {
    const units: string[] = [];
    for (let day = daysOf(periodAt(unit, from)).from; day <= to; day = shiftMonths(day, MONTHS[unit]))
      units.push(periodAt(unit, day));
    return units;
  };
  const months = split("month"),
    quarters = split("quarter");
  if (months.length < 2) return [];
  const units = months.length <= MAX_PARTS ? months : quarters.length <= MAX_PARTS ? quarters : split("year");
  return units.map((unit) => {
    const days = daysOf(unit);
    const isCut = kind === "range" && (days.from < bounds.from || (bounds.to !== "" && days.to > bounds.to));
    return {
      unit,
      period: isCut
        ? rangeOf(
            days.from < bounds.from ? bounds.from : days.from,
            bounds.to && days.to > bounds.to ? bounds.to : days.to,
          )
        : unit,
    };
  });
}
