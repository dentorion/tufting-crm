import { MAX_LENGTH } from "../../shared/domain";
import { dueAfterDone, isMonth, MAX_LEAD_DAYS } from "../../shared/production";
import type { ProductionPlan } from "../../shared/types";
import { bad, date, type Input, int, optionalText, title } from "../input";
import type { ActionGroup } from "./types";

/** Точная дата или месяц без дня. */
function dueDate(v: unknown): string {
  if (typeof v !== "string" || !isMonth(v)) return date(v);
  date(`${v}-01`);
  return v;
}

const planInput = (p: Input) => ({
  title: title(p.title, MAX_LENGTH.name),
  due: dueDate(p.due),
  comment: optionalText(p.comment, MAX_LENGTH.comment),
  lead_days: int(p.lead_days, 0, MAX_LEAD_DAYS),
  yearly: p.yearly === true ? 1 : 0,
});

/** Подробности для истории. */
const about = ({ title, due }: Pick<ProductionPlan, "title" | "due">) => ({ name: title, due });

export const productionActions = {
  async "production.add"(tx, p) {
    const row = planInput(p);
    tx.insert("production_plans", row);
    return about(row);
  },

  async "production.edit"(tx, p) {
    const plan = await tx.get("production_plans", p.plan_id),
      row = planInput(p);
    tx.update("production_plans", plan, row);
    return about(row);
  },

  async "production.done"(tx, p) {
    const plan = await tx.get("production_plans", p.plan_id),
      done_on = date(p.date);
    if (plan.done_on) bad();
    if (plan.yearly) {
      const next = dueAfterDone(plan, done_on);
      tx.update("production_plans", plan, { due: next });
      return { ...about(plan), next };
    }
    tx.update("production_plans", plan, { done_on });
    return about(plan);
  },

  async "production.reopen"(tx, p) {
    const plan = await tx.get("production_plans", p.plan_id);
    if (!plan.done_on) bad();
    tx.update("production_plans", plan, { done_on: null });
    return about(plan);
  },

  async "production.remove"(tx, p) {
    const plan = await tx.get("production_plans", p.plan_id);
    await tx.remove("production_plans", plan.id);
    return about(plan);
  },
} satisfies ActionGroup;
