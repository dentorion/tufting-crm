import { expect, test } from "vitest";
import { fromReport, links, readVisit, reportPeriod } from "./links";
import { daysOf, isInPeriod, isPeriod, periodName } from "./period";
import { neighbour, partsOf, periodAt, previousOf } from "./periodSteps";

test("границы периодов входят в период, соседние дни нет", () => {
  expect(daysOf("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  expect(daysOf("2026-q4")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
  const inside = (period: string) =>
    ["2026-09-30", "2026-10-01", "2026-12-31", "2027-01-01"].map((day) => isInPeriod(day, period));
  expect(inside("2026-q4")).toEqual([false, true, true, false]);
  expect(inside("2026-10-01_2026-12-31")).toEqual([false, true, true, false]);
  expect(inside("2026-10-01_")).toEqual([false, true, true, true]);
  expect(inside("_2026-10-01")).toEqual([true, true, false, false]);
  // Записи без дня видны только за всё время.
  expect(["", "2026", "_2026-10-01"].map((p) => isInPeriod("", p))).toEqual([true, false, false]);
  expect(["2026-13", "2026-q5", "x", "2026-1"].some(isPeriod)).toBe(false);
  expect(periodName("2026-q4")).toBe("4 квартал 2026");
  expect(periodName("2026-10-01_")).toBe("01.10.2026 – …");
});

test("соседние периоды переходят через год", () => {
  expect(periodAt("quarter", "2026-03-31")).toBe("2026-q1");
  expect(neighbour("2026-q1", -1)).toBe("2025-q4");
  expect(neighbour("2026-12", 1)).toBe("2027-01");
  expect(neighbour("2026", -1)).toBe("2025");
  expect(neighbour("2026-01-01_2026-01-10", -1)).toBe("2025-12-22_2025-12-31");
  expect(["", "2026-01-01_", "2026-02-01_2026-01-01"].map((p) => neighbour(p, 1))).toEqual([null, null, null]);
});

test("незаконченный период сравнивается с той же частью прошлого", () => {
  expect(previousOf("2026", "2026-12-31")).toEqual({ period: "2025", isPart: false });
  expect(previousOf("2026", "2026-06-14")).toEqual({ period: "2025-01-01_2025-06-14", isPart: true });
  expect(previousOf("2026-03", "2026-03-30")).toEqual({ period: "2026-02-01_2026-02-28", isPart: true });
  expect(previousOf("2025", "2026-06-14")).toEqual({ period: "2024", isPart: false });
  expect(previousOf("", "2026-06-14")).toBeNull();
});

test("столбики: месяцы, а длинный период кварталами или годами", () => {
  const units = (period: string, first = "2024-07-05", last = "2026-12-20") =>
    partsOf(period, first, last).map((x) => x.unit);
  expect(units("2026")).toHaveLength(12);
  expect(units("2026-q2")).toEqual(["2026-04", "2026-05", "2026-06"]);
  expect(units("2026-05")).toEqual([]);
  expect(units("")).toHaveLength(10);
  expect(units("", "2019-07-05")).toEqual(["2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
  // Крайние столбики считают только выбранные дни.
  expect(partsOf("2026-01-20_2026-02-10", "2024-07-05", "2026-12-20")).toEqual([
    { unit: "2026-01", period: "2026-01-20_2026-01-31" },
    { unit: "2026-02", period: "2026-02-01_2026-02-10" },
  ]);
  // Пока год дописывают, в поле стоит «0002».
  expect(units("0002-01-01_2024-09-01")).toEqual(["2024-07", "2024-08", "2024-09"]);
});

test("ссылка из рапорта помнит период списка и сам рапорт", () => {
  const visit = (period: string, report: string) => readVisit(fromReport(links.ads, period, report).split("?")[1]);
  expect(visit("2026-03", "2026")).toEqual({ period: "2026-03", back: "#more/reports/2026" });
  expect(visit("", "")).toEqual({ period: "", back: "#more/reports/all" });
  expect(readVisit(undefined)).toBeUndefined();
  expect(readVisit("period=x&report=2026")).toBeUndefined();
  expect([reportPeriod("all"), reportPeriod("2026-q1"), reportPeriod("x"), reportPeriod()]).toEqual([
    "",
    "2026-q1",
    undefined,
    undefined,
  ]);
});
