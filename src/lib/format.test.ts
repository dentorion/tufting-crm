import { afterEach, expect, test } from "vitest";
import { day, daysUntil, exact, grosz, num, setTimeZone, today, typedNumber, WHOLE } from "./format";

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

test("в поле числа не попадает лишнее, а вставленное не меняет величину", () => {
  const whole = (text: string) => typedNumber(text, WHOLE),
    money = (text: string) => typedNumber(text, 100);
  expect(["", "0", "125", " 1 200\n"].map(whole)).toEqual(["", "0", "125", "1200"]);
  expect(["12,5", "12.", "12a", "-5", "1e3", "2 кг"].map(whole)).toEqual(Array(6).fill(null));
  expect(["", "0,", ",5", "12.5", "1 200,50 zł", "99PLN"].map(money)).toEqual([
    "",
    "0,",
    ",5",
    "12.5",
    "1200,50",
    "99",
  ]);
  expect(["1,2,3", "1.200,50", "1,234", "12a", "-5"].map(money)).toEqual(Array(5).fill(null));
  expect(["0,1234", "0,12345"].map((x) => typedNumber(x, 10_000))).toEqual(["0,1234", null]);
});
