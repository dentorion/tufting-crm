// Период для отбора записей: "" весь, "2026" год, "2026-12" месяц, "2026-q4" квартал, "2026-12-05_2026-12-24" свои дни,
// оба входят, пустой конец значит «без границы». Дни записей тоже строки: "2026-12-24", поэтому их сравниваем как строки.
import { lang, t } from "../i18n";
import { day } from "./format";

const YEAR_LENGTH = 4;
const MONTH_LENGTH = 7;
const DAY_LENGTH = 10;

export const yearOf = (day: string) => day.slice(0, YEAR_LENGTH);
/** "2026-12" */
export const monthOf = (day: string) => day.slice(0, MONTH_LENGTH);
/** День из записи со временем: "2026-12-24T21:05:00". */
export const dayOf = (at: string) => at.slice(0, DAY_LENGTH);

const PATTERNS = {
  all: /^$/,
  year: /^\d{4}$/,
  month: /^\d{4}-(0[1-9]|1[0-2])$/,
  quarter: /^\d{4}-q[1-4]$/,
  range: /^(\d{4}-\d\d-\d\d)?_(\d{4}-\d\d-\d\d)?$/,
};
export type PeriodKind = keyof typeof PATTERNS;
const kindIn = (text: string) => (Object.keys(PATTERNS) as PeriodKind[]).find((kind) => PATTERNS[kind].test(text));
/** Период из адреса страницы мог прийти с ошибкой. */
export const isPeriod = (text: string) => kindIn(text) !== undefined;
export const periodKind = (period: string): PeriodKind => kindIn(period) ?? "all";

const QUARTER_MONTHS = 3;
export const quarterOf = (day: string) =>
  `${yearOf(day)}-q${Math.ceil(Number(day.slice(YEAR_LENGTH + 1, MONTH_LENGTH)) / QUARTER_MONTHS)}`;
/** Номер квартала для "2026-q4". */
export const quarterNumber = (quarter: string) => Number(quarter.at(-1));
export const rangeOf = (from: string, to: string) => `${from}_${to}`;

/** Первый и последний день периода. Пусто: с этой стороны границы нет. */
export function daysOf(period: string): { from: string; to: string } {
  const year = Number(yearOf(period));
  /** last: номер последнего месяца, день 0 следующего это его конец. */
  const months = (first: number, last: number) => ({
    from: dayOf(new Date(Date.UTC(year, first - 1)).toISOString()),
    to: dayOf(new Date(Date.UTC(year, last, 0)).toISOString()),
  });
  switch (periodKind(period)) {
    case "all":
      return { from: "", to: "" };
    case "year":
      return months(1, 12);
    case "month": {
      const month = Number(period.slice(YEAR_LENGTH + 1));
      return months(month, month);
    }
    case "quarter": {
      const last = quarterNumber(period) * QUARTER_MONTHS;
      return months(last - QUARTER_MONTHS + 1, last);
    }
    case "range": {
      const [from, to] = period.split("_");
      return { from, to };
    }
  }
}
/** У записи может не быть дня, тогда она входит только в весь период. */
export function isInPeriod(day: string, period: string): boolean {
  if (!period) return true;
  const { from, to } = daysOf(period);
  return day !== "" && day >= from && (!to || day <= to);
}

const unique = (list: string[]) => [...new Set(list)].sort();
/** Годы, в которых есть записи, новые сверху. */
export const yearsOf = (days: string[]) => unique(days.map(yearOf)).reverse();
/** Месяцы, в которых есть записи: ["2026-09", "2026-12"]. year: только этого года. */
export const monthsOf = (days: string[], year = "") => unique(days.filter((d) => d.startsWith(year)).map(monthOf));

/** «Декабрь» для "2026-12". */
export function monthName(month: string): string {
  const name = new Date(month).toLocaleDateString(lang, { month: "long", timeZone: "UTC" });
  return name[0].toUpperCase() + name.slice(1);
}

/** Период внутри фразы: «весь период», «2026 год», «декабрь 2026», «4 квартал 2026», «05.12.2026 – 24.12.2026». */
export function periodName(period: string): string {
  const year = yearOf(period);
  switch (periodKind(period)) {
    case "all":
      return t("period.all").toLowerCase();
    case "year":
      return t("period.ofYear", { y: year });
    case "month":
      return `${monthName(period).toLowerCase()} ${year}`;
    case "quarter":
      return t("period.ofQuarter", { n: quarterNumber(period), y: year });
    case "range": {
      const { from, to } = daysOf(period);
      return `${from ? day(from) : "…"} – ${to ? day(to) : "…"}`;
    }
  }
}

/** День ровно год назад: с него считаем последние 12 месяцев. Дни сравниваем как строки, поэтому 29 февраля не мешает. */
export const yearBefore = (day: string) => `${Number(yearOf(day)) - 1}${day.slice(YEAR_LENGTH)}`;
