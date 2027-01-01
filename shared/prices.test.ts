import { expect, test } from "vitest";
import { averagePrice, priceHistory } from "./prices";
import type { Material, Purchase, Yarn } from "./types";

const yarns = [
  { id: "n1", brand: "YarnArt", model: "Norway" },
  { id: "n2", brand: "YarnArt", model: "Norway" },
  { id: "m", brand: "YarnArt", model: "Merino Bulky" },
  { id: "p", brand: "Bester", model: "Puchatek" },
] as Yarn[];
const materials = [
  { id: "c", kind: "canvas", name: "Полотно" },
  { id: "g", kind: "glue", name: "Клей А" },
  { id: "g2", kind: "glue", name: "Клей Б" },
] as Material[];
const goods = { yarns, materials };
const row = (yarn_id: string | null, qty: number, total: number, skein_g = 100) => ({ yarn_id, qty, total, skein_g });
const on = (bought_on: string, ...items: object[]) => ({ bought_on, items }) as Purchase;

test("точка это средняя за день с учётом веса, цвета и разные закупки дня вместе", () => {
  const [merino, norway] = priceHistory(
    [
      on("2026-03-01", row("n1", 1, 1000), row("n2", 3, 2400)),
      on("2026-03-01", row("n1", 2, 1000, 50), row(null, 1, 9999), row("p", 1, 1)),
      on("2024-04-10", row("m", 6, 6100), row("m", 4, 3900), row("n1", 1, 0)),
      on("2026-01-10", row("n1", 5, 5000)),
    ],
    goods,
    "yarn",
  );
  expect(merino).toEqual({
    name: "Merino Bulky",
    points: [{ date: "2024-04-10", price: 1000, amount: 10, total: 10_000 }],
    average: 1000,
    last: { date: "2024-04-10", price: 1000, amount: 10, total: 10_000 },
    min: { date: "2024-04-10", price: 1000, amount: 10, total: 10_000 },
    max: { date: "2024-04-10", price: 1000, amount: 10, total: 10_000 },
    change: null,
  });
  expect(norway.points).toEqual([
    { date: "2026-01-10", price: 1000, amount: 5, total: 5000 },
    { date: "2026-03-01", price: 880, amount: 6, total: 4400 },
  ]);
  // 9400 грошей за 1000 г, последняя цена на 6% ниже.
  expect([norway.average, norway.change, norway.min.price, norway.max.price]).toEqual([940, -6, 880, 1000]);
});

test("закупок фирмы нет", () => {
  expect(priceHistory([on("2026-01-01", row("p", 1, 100))], goods, "yarn")).toEqual([]);
});

test("ткань считается за м², клей за кг: разные размеры сравнимы, марки вместе", () => {
  const buys = [
    on("2026-01-01", { material_id: "c", qty: 40_000, total: 8000 }, { material_id: "c", qty: 60_000, total: 13_000 }),
    on("2026-01-01", { material_id: "g", qty: 2, can_g: 4000, total: 10_000 }),
    on("2026-02-01", { material_id: "g2", qty: 1, can_g: 7000, total: 7000 }),
  ];
  expect(priceHistory(buys, goods, "canvas")[0].points).toEqual([
    { date: "2026-01-01", price: 2100, amount: 100_000, total: 21_000 },
  ]);
  expect(priceHistory(buys, goods, "glue")[0]).toMatchObject({
    points: [
      { date: "2026-01-01", price: 1250, amount: 8000, total: 10_000 },
      { date: "2026-02-01", price: 1000, amount: 7000, total: 7000 },
    ],
    average: 1133,
    change: -12,
  });
});

test("средняя цена: все фирмы пряжи вместе, период с границами, без покупок null", () => {
  const purchases = [
    on("2024-05-01", row("n1", 1, 1000), row("p", 3, 6000)),
    on("2025-06-10", row("m", 2, 1000, 50), row("n2", 1, 0)),
    on("2026-06-10", { material_id: "c", qty: 20_000, total: 3000 }),
    on("2026-06-11", row("p", 1, 9000)),
  ];
  const average = (kind: "yarn" | "canvas" | "glue", from?: string, to?: string) =>
    averagePrice({ purchases, materials }, kind, { from, to });
  // 8000 грошей за 500 г, подарок не в счёт.
  expect(average("yarn", undefined, "2026-06-10")).toBe(1600);
  expect(average("yarn", "2025-06-10", "2026-06-10")).toBe(1000);
  expect(average("yarn", "2025-06-11", "2026-06-10")).toBeNull();
  expect(average("canvas")).toBe(1500);
  expect(average("glue")).toBeNull();
});

test("средняя цена за единицу взвешена по количеству и не берёт другие товары той же закупки", () => {
  const kinds = [
    { id: "s", kind: "stick" },
    { id: "b", kind: "backing" },
  ] as Material[];
  const item = (material_id: string, qty: number, total: number) => ({ material_id, yarn_id: null, qty, total });
  const bought = [
    { bought_on: "2026-01-01", items: [item("s", 100, 1000), item("b", 50_000, 9000)] },
    { bought_on: "2026-02-01", items: [item("s", 300, 6000)] },
  ] as Purchase[];
  expect(averagePrice({ purchases: bought, materials: kinds }, "stick")).toBe(17.5);
  expect(averagePrice({ purchases: bought, materials: kinds }, "backing")).toBe(1800);
  expect(averagePrice({ purchases: bought, materials: kinds }, "canvas")).toBeNull();
});
