import { expect, test } from "vitest";
import { monthTicks, priceTicks, yearStarts } from "./axis";

test("цены: не больше четырёх круглых делений, данные внутри", () => {
  expect(priceTicks(899, 1281)).toEqual([800, 1000, 1200, 1400]);
  expect(priceTicks(940, 940)).toEqual([940, 950]);
  expect(priceTicks(1000, 1000)).toEqual([1000, 1010]);
});

test("даты: начала месяцев через равные промежутки", () => {
  expect(monthTicks("2025-01-12", "2025-12-11")).toEqual(["2025-04-01", "2025-07-01", "2025-10-01"]);
  expect(monthTicks("2026-03-16", "2026-06-02")).toEqual(["2026-04-01", "2026-05-01", "2026-06-01"]);
  expect(monthTicks("2026-03-02", "2026-04-20")).toEqual([]);
});

test("годы: граница на каждое 1 января внутри периода", () => {
  expect(yearStarts("2024-08-13", "2026-12-05")).toEqual(["2025-01-01", "2026-01-01"]);
  expect(yearStarts("2025-12-30", "2026-01-02")).toEqual(["2026-01-01"]);
  expect(yearStarts("2026-01-01", "2026-12-31")).toEqual([]);
});
