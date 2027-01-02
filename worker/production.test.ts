import { expect, test } from "vitest";
import { eventText } from "../src/lib/events";
import { act, d, get } from "./testing";

const PLAN = { title: "Премьера фильма", due: "2027-05", comment: "Ковёр с героем", lead_days: 30 };

test("план: добавить, изменить, сделать, вернуть, удалить и отменить", async () => {
  let s = await act("production.add", PLAN);
  const [{ id }] = s.production_plans;
  expect(s.production_plans).toMatchObject([{ ...PLAN, done_on: null }]);

  s = await act("production.edit", { ...PLAN, plan_id: id, due: "2027-05-15", comment: "", lead_days: 0 });
  expect(s.production_plans).toMatchObject([{ due: "2027-05-15", comment: "", lead_days: 0 }]);

  s = await act("production.done", { plan_id: id, date: d });
  expect(s.production_plans[0].done_on).toBe(d);
  expect((await act("production.done", { plan_id: id, date: d })).error).toBeDefined();
  s = await act("production.reopen", { plan_id: id });
  expect(s.production_plans[0].done_on).toBeNull();

  const before = s.production_plans;
  s = await act("production.remove", { plan_id: id });
  expect(s.production_plans).toEqual([]);
  s = await act("undo", { seq: s.events[0].seq });
  expect(s.production_plans).toEqual(before);
});

test("ежегодный план: «Сделано» переносит срок на год, отмена возвращает", async () => {
  let s = await act("production.add", { ...PLAN, title: "Хэллоуин", due: "2027-10-31", yearly: true });
  const { id } = s.production_plans.at(-1),
    plan = () => s.production_plans.find((p: any) => p.id === id);
  s = await act("production.done", { plan_id: id, date: "2027-10-01" });
  expect(plan()).toMatchObject({ due: "2028-10-31", done_on: null, yearly: 1 });
  expect(eventText(s.events[0])).toBe("План «Хэллоуин» выполнен, следующий срок 31.10.2028");
  s = await act("undo", { seq: s.events[0].seq });
  expect(plan().due).toBe("2027-10-31");
});

test("неверные срок, название и число дней не принимаются", async () => {
  const count = (await get()).production_plans.length;
  for (const wrong of [
    ...[{ due: "2027-13" }, { due: "2027-02-30" }, { due: "2027" }, { due: null }],
    ...[{ title: "  " }, { lead_days: -1 }, { lead_days: 1.5 }, { lead_days: 366 }, { lead_days: null }],
  ])
    expect((await act("production.add", { ...PLAN, ...wrong })).error, JSON.stringify(wrong)).toBeDefined();
  expect((await get()).production_plans).toHaveLength(count);
});
