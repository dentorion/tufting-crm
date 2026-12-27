import { afterEach, expect, test } from "vitest";
import { day, daysUntil, exact, grosz, num, setTimeZone, today } from "./format";

afterEach(() => setTimeZone(null));

test("«сегодня», день события и прошедшие дни считаются по поясу пользователя, а дата без времени не сдвигается", () => {
  const night = new Date("2026-12-31T23:30:00Z");
  setTimeZone("Europe/Warsaw");
  expect(today(night)).toBe("2027-01-01");
  setTimeZone("America/New_York");
  expect(today(night)).toBe("2026-12-31");
  expect(day("2026-12-24")).toBe("24.12.2026");

  setTimeZone("Europe/Warsaw");
  expect(day("2026-12-24T23:30:00Z")).toBe("25.12.2026");
  expect(daysUntil("2026-12-24", "2026-12-24T10:00:00Z")).toBe(0);
  expect(daysUntil("2026-12-24", "2026-12-24T23:30:00Z")).toBe(1);
  // Между датами переводят часы на летнее время.
  expect(daysUntil("2026-03-28", "2026-03-30T10:00:00Z")).toBe(2);
});

test("штуки и деньги с лишними знаками не принимаются, граммы округляются", () => {
  expect(exact("2")).toBe(2);
  expect(exact("2,0")).toBe(2);
  expect(exact("1,5")).toBeNaN();
  expect(grosz("1 234,50")).toBe(123450);
  expect(grosz("1,234")).toBeNaN();
  for (const wrong of ["", "-5", "1,2,3", "abc"]) expect(grosz(wrong), wrong).toBeNaN();
  expect(num("48,5")).toBe(49);
});
