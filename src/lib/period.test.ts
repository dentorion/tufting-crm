import { afterEach, expect, test } from "vitest";
import type { WriteOff } from "../../shared/types";
import { setTimeZone } from "./format";
import { isInPeriod, monthName, monthsOf, periodName, yearsOf } from "./period";
import { writeOffDay } from "./stock";

afterEach(() => setTimeZone(null));

test("на границе месяца и года запись попадает в период по поясу пользователя", () => {
  const at = (at: string, date: string | null = null) => writeOffDay({ at, date } as WriteOff);
  setTimeZone("Europe/Warsaw");
  expect(at("2026-12-31T22:59:59Z")).toBe("2026-12-31");
  expect(at("2026-12-31T23:00:00Z")).toBe("2027-01-01");
  expect(isInPeriod(at("2026-12-31T23:00:00Z"), "2026")).toBe(false);
  expect(isInPeriod(at("2026-12-31T23:00:00Z"), "2027-01")).toBe(true);
  // Летом сдвиг два часа.
  expect(isInPeriod(at("2026-06-30T22:00:00Z"), "2026-07")).toBe(true);
  setTimeZone("America/New_York");
  expect(isInPeriod(at("2026-12-31T23:00:00Z"), "2026-12")).toBe(true);
  // Дату, которую человек выбрал сам, пояс не сдвигает.
  expect(at("2027-01-01T03:00:00Z", "2026-11-30")).toBe("2026-11-30");
});

test("предлагаются только годы и месяцы с записями", () => {
  const days = ["2026-12-01", "2025-01-31", "2026-09-30", "2026-12-24"];
  expect(yearsOf(days)).toEqual(["2026", "2025"]);
  expect(monthsOf(days, "2026")).toEqual(["2026-09", "2026-12"]);
  expect(monthsOf(days)).toEqual([...new Set(days.map((d) => d.slice(0, 7)))].sort());
  expect(monthName("2026-12")).toBe("Декабрь");
  expect(["", "2026", "2026-12"].map(periodName)).toEqual(["весь период", "2026 год", "декабрь 2026"]);
  expect(isInPeriod("2025-01-31", "")).toBe(true);
});
