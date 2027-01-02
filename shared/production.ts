// Планируемое производство: какой ковёр и к какой дате сделать. Склад и себестоимость планы не меняют.
import { addDays } from "./days";
import type { ProductionPlan } from "./types";

/** За сколько дней до срока предлагаем начинать. */
export const DEFAULT_LEAD_DAYS = 30;
export const MAX_LEAD_DAYS = 365;

/** passed: срок прошёл. start: пора начинать. */
export type PlanState = "waiting" | "start" | "today" | "passed";
type Due = Pick<ProductionPlan, "due" | "lead_days">;

/** Срок без дня: «2027-05». Точная дата длиннее. */
export const isMonth = (due: string) => due.length === "2027-05".length;
/** Первый день срока. У точной даты он же и последний. */
const firstDay = (due: string) => (isMonth(due) ? `${due}-01` : due);
function lastDay(due: string): string {
  if (!isMonth(due)) return due;
  const [year, month] = due.split("-").map(Number);
  // Нулевой день следующего месяца это последний день этого.
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, firstDay(due).length);
}

/** today: день в поясе того, кто смотрит. Месяц начинается первым числом, а проходит только целиком. */
export function planState({ due, lead_days }: Due, today: string): PlanState {
  if (today > lastDay(due)) return "passed";
  if (today === due) return "today";
  return today >= addDays(firstDay(due), -lead_days) ? "start" : "waiting";
}

/** Сколько дней ежегодный план показываем прошедшим. Потом ближайшим становится срок следующего года. */
const PASSED_SHOWN_DAYS = 7;
const LEAP_DAY = "-02-29";

/** Тот же срок через n лет. 29 февраля в обычный год это 28-е. */
function yearsLater(due: string, n: number): string {
  const year = Number(due.slice(0, "2027".length)) + n,
    later = year + due.slice("2027".length);
  // Такого дня в году нет: Date перешёл бы на 1 марта.
  return later.endsWith(LEAP_DAY) && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1 ? `${year}-02-28` : later;
}

/** Ближайший срок. У обычного плана это он сам. */
function nearestDue({ due, yearly }: Pick<ProductionPlan, "due" | "yearly">, today: string): string {
  let n = 0;
  if (yearly) while (today > addDays(lastDay(yearsLater(due, n)), PASSED_SHOWN_DAYS)) n++;
  return yearsLater(due, n);
}
/** Срок ежегодного плана после «Сделано». */
export const dueAfterDone = (plan: ProductionPlan, today: string) => yearsLater(nearestDue(plan, today), 1);

/** Несделанные планы с ближайшими сроками по порядку. */
export const openPlans = (plans: ProductionPlan[], today: string): ProductionPlan[] =>
  plans
    .filter((p) => !p.done_on)
    .map((p) => ({ ...p, due: nearestDue(p, today) }))
    .sort(byDue);

/** От какого дня считать, сколько осталось или прошло. */
export const countedDay = (due: string, today: string) => (today > lastDay(due) ? lastDay(due) : firstDay(due));

/** Сначала ближайший срок. Месяц без дня стоит перед датами этого месяца. */
export const byDue = (a: Due, b: Due) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
