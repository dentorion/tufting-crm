import { expect, test } from "vitest";
import { byDue, countedDay, DEFAULT_LEAD_DAYS, dueAfterDone, openPlans, planState } from "./production";
import type { ProductionPlan } from "./types";

const yearly = (due: string) => ({ due, yearly: 1, done_on: null }) as ProductionPlan;
const nearest = (due: string, today: string) => openPlans([yearly(due)], today)[0].due;

test("ежегодный: неделю показан прошедшим, потом срок следующего года", () => {
  expect(nearest("2027-02-14", "2027-02-21")).toBe("2027-02-14");
  expect(nearest("2027-02-14", "2027-02-22")).toBe("2028-02-14");
  expect(nearest("2027-02-14", "2030-06-01")).toBe("2031-02-14");
  expect(nearest("2027-05", "2027-06-07")).toBe("2027-05");
  expect(nearest("2027-05", "2027-06-08")).toBe("2028-05");
  expect(openPlans([{ ...yearly("2027-02-14"), yearly: 0 }], "2030-06-01")[0].due).toBe("2027-02-14");
  expect(openPlans([{ ...yearly("2027-02-14"), done_on: "2027-02-01" }], "2027-02-02")).toEqual([]);
});

test("ежегодный после «Сделано» переходит на год вперёд от того срока, который показан", () => {
  expect(dueAfterDone(yearly("2027-10-31"), "2027-09-20")).toBe("2028-10-31");
  expect(dueAfterDone(yearly("2027-10-31"), "2027-11-03")).toBe("2028-10-31");
  expect(dueAfterDone(yearly("2027-05"), "2027-04-01")).toBe("2028-05");
});

test("29 февраля в обычный год это 28-е", () => {
  expect(nearest("2028-02-29", "2028-03-08")).toBe("2029-02-28");
  expect(nearest("2028-02-29", "2031-03-08")).toBe("2032-02-29");
  expect(dueAfterDone(yearly("2028-02-29"), "2028-02-20")).toBe("2029-02-28");
});

const state = (due: string, today: string, lead_days = DEFAULT_LEAD_DAYS) => planState({ due, lead_days }, today);

test("точная дата: ждёт, пора начинать, сегодня, прошло", () => {
  expect(state("2027-05-15", "2027-04-14")).toBe("waiting");
  expect(state("2027-05-15", "2027-04-15")).toBe("start");
  expect(state("2027-05-15", "2027-05-14")).toBe("start");
  expect(state("2027-05-15", "2027-05-15")).toBe("today");
  expect(state("2027-05-15", "2027-05-16")).toBe("passed");
  // Ноль дней: начинать в сам день.
  expect(state("2027-05-15", "2027-05-14", 0)).toBe("waiting");
});

test("только месяц: начинать до первого числа, прошёл, когда кончился", () => {
  expect(state("2027-05", "2027-03-31")).toBe("waiting");
  expect(state("2027-05", "2027-04-01")).toBe("start");
  expect(state("2027-05", "2027-05-31")).toBe("start");
  expect(state("2027-05", "2027-06-01")).toBe("passed");
  expect(state("2028-02", "2028-02-29")).toBe("start");
  expect(state("2027-12", "2028-01-01")).toBe("passed");
});

test("дни месяца считаем до его начала, а потом от его конца", () => {
  expect(countedDay("2027-05", "2027-04-20")).toBe("2027-05-01");
  expect(countedDay("2027-02", "2027-03-03")).toBe("2027-02-28");
  expect(countedDay("2027-05-15", "2027-05-20")).toBe("2027-05-15");
});

test("порядок по сроку, месяц перед его датами", () => {
  const order = ["2027-06", "2027-05-15", "2026-12-31", "2027-05"].map((due) => ({ due, lead_days: 0 })).sort(byDue);
  expect(order.map((x) => x.due)).toEqual(["2026-12-31", "2027-05", "2027-05-15", "2027-06"]);
});
