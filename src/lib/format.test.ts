import { afterEach, expect, test } from "vitest";
import { dateTime, day, daysUntil, setTimeZone, today } from "./format";
import { findZones, offsetIn, zoneLabel } from "./zones";

afterEach(() => setTimeZone(null));

test("«сегодня» и конец месяца считаются по поясу пользователя", () => {
  const night = new Date("2026-12-31T23:30:00Z");
  setTimeZone("Europe/Warsaw");
  expect(today(night)).toBe("2027-01-01");
  setTimeZone("America/New_York");
  expect(today(night)).toBe("2026-12-31");
});

test("время события сдвигается по поясу, а дата без времени нет", () => {
  for (const zone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    setTimeZone(zone);
    expect(day("2026-12-24")).toBe("24.12.2026");
  }
  setTimeZone("Europe/Warsaw");
  expect(day("2026-12-24T23:30:00Z")).toBe("25.12.2026");
});

test("летнее время учитывается", () => {
  setTimeZone("Europe/Warsaw");
  expect(dateTime("2026-01-15T12:00:00Z")).toContain("13:00");
  expect(dateTime("2026-07-15T12:00:00Z")).toContain("14:00");
  // Перевод часов 29 марта 2026: в 01:00 UTC сразу наступает 03:00.
  expect(dateTime("2026-03-29T00:59:00Z")).toContain("01:59");
  expect(dateTime("2026-03-29T01:00:00Z")).toContain("03:00");
  expect(offsetIn("Europe/Warsaw", new Date("2026-07-15T12:00:00Z"))).toBe(120);
  expect(zoneLabel("Asia/Kathmandu", new Date("2026-07-15T12:00:00Z"))).toContain("UTC+5:45");
});

test("поиск пояса не зависит от регистра и пробела", () => {
  expect(findZones("new york")).toEqual(["America/New_York"]);
  expect(findZones("WARSAW")).toEqual(["Europe/Warsaw"]);
});

test("сколько дней прошло, считаем по календарю пользователя", () => {
  setTimeZone("Europe/Warsaw");
  expect(daysUntil("2026-12-24", "2026-12-24T10:00:00Z")).toBe(0);
  expect(daysUntil("2026-12-24", "2026-12-24T23:30:00Z")).toBe(1);
  expect(daysUntil("2026-03-28", "2026-03-30T10:00:00Z")).toBe(2);
});
