import { expect, test } from "vitest";
import { rugCost, usageCost, yearPrice } from "./norms";
import type { Material, Purchase, RugNorm } from "./types";

test("стоимость расхода: своя единица у каждого вида, дроби округляются до гроша", () => {
  expect(usageCost("yarn", 850, 1030)).toBe(8755);
  expect(usageCost("glue", 1333, 1376)).toBe(1834);
  expect(usageCost("canvas", 6400, 1823)).toBe(1167);
  expect(usageCost("spray", 50, 1100)).toBe(550);
  expect(usageCost("stick", 21, 12.4)).toBe(260);
});

test("нет расхода или цены: null, а ноль стоит ноль и без цены. Итог только из полного набора", () => {
  const materials = [{ id: "c", kind: "canvas" }] as Material[],
    purchases = [
      { bought_on: "2026-01-01", items: [{ yarn_id: null, material_id: "c", qty: 10_000, total: 2000 }] },
    ] as unknown as Purchase[];
  const cost = (norms: object) =>
    rugCost(
      { purchases, materials, rug_norms: Object.entries(norms).map(([id, qty]) => ({ id, qty }) as RugNorm) },
      "2026-12-30",
    );
  const zeros = { yarn: 0, backing: 0, glue: 0, spray: 0, stick: 0 };
  expect(cost({ canvas: 5000 })).toMatchObject({ of: { canvas: 1000, yarn: null }, total: null });
  expect(cost({ ...zeros, canvas: 5000 })).toMatchObject({ of: { yarn: 0 }, total: 1000 });
  expect(cost({ ...zeros, canvas: 5000, glue: 100 })).toMatchObject({ of: { glue: null }, total: null });
});

test("цена для расхода: средняя за последние 12 месяцев, а если за год не покупали, за всё время", () => {
  const materials = [{ id: "s", kind: "spray" }] as Material[],
    bought = (bought_on: string, total: number, qty = 100) => ({
      bought_on,
      items: [{ yarn_id: null, material_id: "s", qty, total }],
    }),
    priceOf = (...purchases: object[]) =>
      yearPrice({ purchases: purchases as Purchase[], materials }, "spray", "2027-01-02");
  const old = bought("2026-01-01", 500),
    first = bought("2026-01-02", 1090);
  expect(priceOf(old, first, bought("2026-12-30", 1190))).toEqual({ price: 1140, isOld: false });
  // Три банки по новой цене весят больше одной по старой.
  expect(priceOf(first, bought("2026-12-30", 3570, 300))).toEqual({ price: 1165, isOld: false });
  expect(priceOf(old)).toEqual({ price: 500, isOld: true });
  expect(priceOf()).toEqual({ price: null, isOld: false });
});
