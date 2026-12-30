// Период для отбора записей: "" весь, "2026" год, "2026-12" месяц. Дни записей тоже строки: "2026-12-24",
// поэтому запись входит в период, если её день с него начинается.
import { lang, t } from "../i18n";

const YEAR_LENGTH = 4;
const MONTH_LENGTH = 7;
const DAY_LENGTH = 10;

export const yearOf = (day: string) => day.slice(0, YEAR_LENGTH);
/** "2026-12" */
export const monthOf = (day: string) => day.slice(0, MONTH_LENGTH);
/** День из записи со временем: "2026-12-24T21:05:00". */
export const dayOf = (at: string) => at.slice(0, DAY_LENGTH);
export const isInPeriod = (day: string, period: string) => day.startsWith(period);

const unique = (list: string[]) => [...new Set(list)].sort();
/** Годы, в которых есть записи, новые сверху. */
export const yearsOf = (days: string[]) => unique(days.map(yearOf)).reverse();
/** Месяцы года, в которых есть записи: ["2026-09", "2026-12"]. */
export const monthsOf = (days: string[], year: string) => unique(days.filter((d) => yearOf(d) === year).map(monthOf));

/** «Декабрь» для "2026-12". */
export function monthName(month: string): string {
  const name = new Date(month).toLocaleDateString(lang, { month: "long", timeZone: "UTC" });
  return name[0].toUpperCase() + name.slice(1);
}

/** Период внутри фразы: «весь период», «2026 год», «декабрь 2026». */
export function periodName(period: string): string {
  const year = yearOf(period);
  if (!year) return t("period.all").toLowerCase();
  return period === year ? t("period.ofYear", { y: year }) : `${monthName(period).toLowerCase()} ${year}`;
}

/** День ровно год назад: с него считаем последние 12 месяцев. Дни сравниваем как строки, поэтому 29 февраля не мешает. */
export const yearBefore = (day: string) => `${Number(yearOf(day)) - 1}${day.slice(YEAR_LENGTH)}`;
