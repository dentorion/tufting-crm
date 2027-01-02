// Сроки планируемого производства словами.
import { countedDay, isMonth, type PlanState } from "../../shared/production";
import { lang, t } from "../i18n";
import { day, DAY_MS } from "./format";

/** Цвет срока: пора начинать спокойно выделено, прошедшее красное. */
export const dueColor: Record<PlanState, string> = {
  waiting: "text-muted",
  start: "text-accent",
  today: "text-accent",
  passed: "text-danger",
};

/** До точной даты осталось больше: показываем саму дату, а не дни. */
const FAR_DAYS = 90;
const relative = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });

const monthName = (month: number) =>
  new Date(Date.UTC(2000, month)).toLocaleDateString(lang, { month: "long", timeZone: "UTC" });
/** Названия месяцев с номерами для списка: «01», «январь». */
export const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  id: String(i + 1).padStart(2, "0"),
  name: monthName(i),
}));

/** «15.05.2027» или «май 2027». */
export function dueDate(due: string): string {
  if (!isMonth(due)) return day(due);
  const [year, month] = due.split("-");
  return `${monthName(Number(month) - 1)} ${year}`;
}

/** «через 12 дней», «сегодня», «3 дня назад», а далеко впереди сам срок. Месяц до его конца называем месяцем. */
export function dueText(due: string, today: string): string {
  const days = Math.round((Date.parse(countedDay(due, today)) - Date.parse(today)) / DAY_MS),
    isNow = today.startsWith(due);
  if (isMonth(due) && (isNow || days > 0)) return isNow ? t("make.thisMonth") : dueDate(due);
  return days > FAR_DAYS ? dueDate(due) : relative.format(days, "day");
}
