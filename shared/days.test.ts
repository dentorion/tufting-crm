import { expect, test } from "vitest";
import { boundsOf } from "./days";

const WARSAW = "Europe/Warsaw";

test("день начинается и кончается в полночь по поясу человека", () => {
  const day = { kind: "day", day: "2026-12-24" } as const;
  expect(boundsOf(day, "2026-12-30", WARSAW)).toEqual({
    from: "2026-12-23T23:00:00.000Z",
    to: "2026-12-24T23:00:00.000Z",
  });
  expect(boundsOf(day, "2026-12-30", "America/New_York").from).toBe("2026-12-24T05:00:00.000Z");
  expect(boundsOf({ kind: "all" }, "2026-12-30", WARSAW)).toEqual({});
});

test("перевод часов: в марте день короче на час, в октябре длиннее", () => {
  const hours = (day: string) => {
    const { from, to } = boundsOf({ kind: "day", day }, "2026-12-30", WARSAW);
    return (Date.parse(to!) - Date.parse(from!)) / 3_600_000;
  };
  expect(["2026-03-28", "2026-03-29", "2026-03-30"].map(hours)).toEqual([24, 23, 24]);
  expect(["2026-10-24", "2026-10-25", "2026-10-26"].map(hours)).toEqual([24, 25, 24]);
});

test("последние дни считаются вместе с сегодняшним, в периоде входят оба дня", () => {
  const last = (days: 1 | 7) => boundsOf({ kind: "last", days }, "2027-01-02", WARSAW);
  expect(last(1)).toEqual({ from: "2027-01-01T23:00:00.000Z", to: undefined });
  expect(last(7).from).toBe("2026-12-26T23:00:00.000Z");
  const range = (from: string, to: string) => boundsOf({ kind: "range", from, to }, "2027-01-02", WARSAW);
  expect(range("2026-12-24", "2026-12-25")).toEqual({
    from: "2026-12-23T23:00:00.000Z",
    to: "2026-12-25T23:00:00.000Z",
  });
  expect(range("", "2026-12-25").from).toBeUndefined();
  // Год ещё дописывают.
  expect(range("0002-12-24", "").from).toBe("1999-12-31T23:00:00.000Z");
});
