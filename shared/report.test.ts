import { expect, test } from "vitest";
import { reportOn } from "./report";
import type { State } from "./types";

const rug = (stage: string, on: string | null, sold_price: number | null = null) => ({
  stage,
  sold_price,
  sold_on: stage === "sold" ? on : null,
  gifted_on: stage === "gifted" ? on : null,
});
const sale = (sold_on: string, more: object = {}) => ({
  sold_on,
  returned_on: null,
  fee: null,
  shipping: null,
  ...more,
});
const s = {
  rugs: [
    rug("sold", "2026-01-01", 10_000),
    rug("sold", "2026-12-31", 5_050),
    rug("sold", "2027-01-01", 7_000),
    rug("gifted", "2026-05-05"),
    rug("gifted", null),
    rug("ready", null),
  ],
  sales: [
    sale("2026-01-01", { fee: 500, shipping: 1_050 }),
    sale("2026-12-31"),
    sale("2027-01-01", { fee: 9_999 }),
    // Вернули: цена и комиссия не считаются, а оплаченная доставка остаётся тратой.
    sale("2026-03-03", { fee: 777, shipping: 777, returned_on: "2026-04-04" }),
  ],
  materials: [
    { id: "g1", kind: "glue" },
    { id: "g2", kind: "glue" },
  ],
  purchases: [
    {
      bought_on: "2026-02-02",
      items: [
        { yarn_id: "y", material_id: null, total: 3_000 },
        { yarn_id: null, material_id: "g1", total: 1_000 },
        { yarn_id: null, material_id: "g2", total: 1_100 },
      ],
    },
    { bought_on: "2025-12-31", items: [{ yarn_id: "y", material_id: null, total: 80_000 }] },
  ],
  ads: [
    { date: "2026-06-06", status: "finished", cost: 2_000 },
    { date: "2026-06-06", status: "planned", cost: 50_000 },
  ],
} as unknown as State;

test("рапорт за год: границы, возврат и траты по видам", () => {
  const report = reportOn(s, (day) => day.startsWith("2026"));
  expect(report).toEqual({
    sales: 15_050,
    sold: 2,
    gifted: 1,
    returned: 1,
    expenses: [
      { what: "yarn", sum: 3_000 },
      { what: "glue", sum: 2_100 },
      { what: "ads", sum: 2_000 },
      { what: "shipping", sum: 1_827 },
      { what: "fee", sum: 500 },
    ],
    spent: 9_427,
    balance: 5_623,
  });
});

test("пустой период: нули, а не ошибка. Подарок без даты виден за всё время", () => {
  expect(reportOn(s, () => false)).toEqual({
    sales: 0,
    sold: 0,
    gifted: 0,
    returned: 0,
    expenses: [],
    spent: 0,
    balance: 0,
  });
  expect(reportOn(s, () => true).gifted).toBe(2);
});
