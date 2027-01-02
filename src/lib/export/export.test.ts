import { expect, test } from "vitest";
import type { TableRows } from "../../../shared/exchange";
import type { ExportSource, State } from "../../../shared/types";
import { exportDocument } from "./document";
import { toSheets } from "./sheets";
import { columnName, xlsx } from "./xlsx";
import { crc32 } from "./zip";

const material = (id: string, kind: string, qty = 0) => ({ id, kind, name: id, qty });
const item = (id: string, link: object, qty: number, total: number, more = {}) => ({
  ...{ id, yarn_id: null, material_id: null, qty, total, can_g: null, skein_g: null },
  ...link,
  ...more,
});
const rug = (id: string, stage: string, listed = 0) => ({
  id,
  canvas_id: "k",
  name: id,
  stage,
  listed,
  yarn_g: 0,
  own_cost: null,
});
const LISTS =
  "shops platforms statuses brands models frames sales ads listings minimums production_plans rug_norms rug_usage writeoffs glue_cans users".split(
    " ",
  );
const state = {
  ...Object.fromEntries(LISTS.map((k) => [k, []])),
  shops: [
    { id: "s1", name: "=1+1", platform: "allegro", url: "", kinds: "yarn", comment: "" },
    { id: "s2", name: "Другой", platform: "site", url: "http://x", kinds: "", comment: "" },
  ],
  statuses: ["tufting", "ready", "listed", "sold"].map((id) => ({ id, name: `этап ${id}`, stage: id, system: 1 })),
  yarns: [
    { id: "y", brand: "YarnArt", model: "Norway", color: "30", color_name: "", skein_g: 100, removed: 0 },
    { id: "gone", brand: "YarnArt", model: "Norway", color: "31", color_name: "", skein_g: 100, removed: 0 },
  ],
  skeins: [
    { id: "a", yarn_id: "y", full_g: 100, weight_g: 100, state: "shelf" },
    { id: "b", yarn_id: "y", full_g: 100, weight_g: 40, state: "shelf" },
    { id: "c", yarn_id: "y", full_g: 100, weight_g: 100, state: "rug", rug_id: "in" },
  ],
  materials: [material("canvas", "canvas", 25_000), material("glue", "glue"), material("spray", "spray", 150)],
  purchases: [
    {
      ...{ id: "p1", bought_on: "2026-05-15", shop_id: "s1", off_stock: 1 },
      items: [
        item("i1", { yarn_id: "y" }, 3, 3003, { skein_g: 100 }),
        item("i2", { material_id: "canvas" }, 40_000, 5010),
      ],
    },
    {
      ...{ id: "p2", bought_on: "2025-02-03", shop_id: "s2", off_stock: 0 },
      items: [
        item("i3", { material_id: "glue" }, 1, 7770, { can_g: 7000 }),
        item("i4", { material_id: "spray" }, 200, 6000),
      ],
    },
  ],
  canvases: [
    { id: "k", frame_id: "f", number: 7, stretched_on: "2026-05-01", stage: "glued", ended: null, mockup: null },
  ],
  frames: [{ id: "f", name: "Рама", removed: 1 }],
  rugs: [rug("in", "ready", 1), rug("sold", "sold", 1), rug("scrapped", "scrapped")],
  listings: [{ id: "l", rug_id: "in", platform_id: null, price: 35_050 }],
} as unknown as State;
const source: ExportSource = {
  ...{ state, tables: {} as TableRows, events: [] },
  // Новые сверху: выставили, закончили, создали.
  changes: [
    { source: "rugs", id: "in", at: "2026-05-03T22:30:00.000Z", user: "Д", before: { listed: 0 } },
    { source: "rugs", id: "in", at: "2026-05-02T10:00:00.000Z", user: "Д", before: { stage: "tufting" } },
    { source: "rugs", id: "in", at: "2026-05-01T10:00:00.000Z", user: "Д", before: null },
    { source: "purchases", id: "p1", at: "2026-05-15T10:00:00.000Z", user: "Денис", before: null },
  ],
};
const make = (scope: "all" | "purchases" | "stock", period = "") =>
  exportDocument(source, { scope, period, timeZone: "Europe/Warsaw", now: new Date("2026-12-30T12:00:00Z") });

test("закупки: деньги в злотых, количество и цена в понятных единицах, пустое это null", () => {
  const doc = make("purchases");
  expect(doc).toMatchObject({ format: "tufting-crm-export", scope: "purchases", period: null, currency: "PLN" });
  const [p1, p2] = doc.purchases!;
  expect(p1).toMatchObject({ date: "2026-05-15", addedToStock: false, addedBy: "Денис", total: 80.13 });
  expect(p1.items).toMatchObject([
    {
      quantity: 3,
      unit: "skein",
      packGrams: 100,
      total: 30.03,
      unitPrice: 10.01,
      unitPricePer: { quantity: 100, unit: "g" },
    },
    { quantity: 4, unit: "m2", packGrams: null, unitPrice: 12.53, unitPricePer: { quantity: 1, unit: "m2" } },
  ]);
  expect(p2.items).toMatchObject([
    { quantity: 1, unit: "can", packGrams: 7000, unitPrice: 11.1, unitPricePer: { quantity: 1, unit: "kg" } },
    { quantity: 2, unit: "piece", unitPrice: 30, unitPricePer: { quantity: 1, unit: "piece" } },
  ]);
  expect(doc.shops![0].url).toBeNull();
});

test("период оставляет только свои закупки, их магазины и товары", () => {
  const doc = make("purchases", "2025");
  expect(doc.period).toBe("2025");
  expect(doc.purchases!.map((p) => p.id)).toEqual(["p2"]);
  expect(doc.shops!.map((x) => x.id)).toEqual(["s2"]);
  expect([doc.yarns!.length, doc.materials!.length]).toEqual([0, 2]);
});

test("склад сейчас: без закончившегося, проданных и списанных", () => {
  const doc = make("stock");
  expect(doc.stock).toMatchObject([
    { yarnId: "y", quantity: 140, unit: "g", wholePacks: 1, openPacks: 1, skeinsInWork: 1 },
    { materialId: "canvas", quantity: 2.5, unit: "m2" },
    { materialId: "spray", quantity: 1.5, unit: "piece" },
  ]);
  expect(doc.rugs!.map((r) => r.id)).toEqual(["in"]);
  // Полотно уже снято, но ковёр на него ссылается. В таблицу «Полотна на рамах» оно не идёт.
  expect([doc.canvases!.length, doc.frames!.length]).toEqual([1, 1]);
  expect(toSheets(doc).map((x) => [x.name, x.rows.length])).toEqual([
    ["Склад сейчас", 3],
    ["Ковры", 1],
    ["Полотна на рамах", 0],
  ]);
});

test("расход без списания: строки с ценами, сумма ковра, лист в таблице; сумма по памяти отдельно", () => {
  const line = (id: string, yarn_id: string | null, kind: string | null, qty: number, cost: number | null) => ({
    ...{ id, rug_id: "in", yarn_id, kind, qty, cost, priced_on: cost && "2026-12-29" },
  });
  const rug_usage = [line("u1", "y", null, 250, 2503), line("u2", null, "backing", 5000, null)];
  const rugs = state.rugs.map((r) => (r.id === "sold" ? { ...r, own_cost: 9000 } : r));
  const tables = { ...source.tables, skeins: [], yarn_usage: [], glue_cans: [], moves: [] } as unknown as TableRows;
  const make = (backing: object[]) =>
    exportDocument(
      { ...source, tables, state: { ...state, rugs, rug_usage, purchases: [...state.purchases, ...backing] } as State },
      { scope: "all", period: "", timeZone: "Europe/Warsaw", now: new Date("2026-12-30T12:00:00Z") },
    );
  // У пряжи цена закреплена, ткань в тот день ещё не покупали: сумма неизвестна.
  const [rug, sold] = make([]).rugs!;
  expect(rug.usage).toMatchObject([
    { yarnId: "y", quantity: 250, unit: "g", cost: 25.03, pricedOn: "2026-12-29" },
    { kind: "backing", quantity: 0.5, unit: "m2", cost: null, pricedOn: null },
  ]);
  expect([rug.usageCost, rug.ownCost, sold.usageCost, sold.ownCost]).toEqual([null, null, null, 90]);
  const sheet = toSheets(make([])).find((x) => x.name === "Расход без списания")!;
  expect(sheet.rows).toHaveLength(2);
});

test("этапы ковра восстановлены по записям для отмены, день в поясе человека", () => {
  const doc = make("stock");
  expect(doc.rugs![0].stageHistory.map((x) => x.stage)).toEqual(["tufting", "ready", "listed"]);
  const [, { columns, rows }] = toSheets(doc);
  expect(rows[0][columns.findIndex((c) => c.title === "В продаже с")]).toBe("2026-05-04");
});

test("таблица закупок: строка на товар; числа и даты настоящие, текст с «=» не формула", () => {
  const [sheet] = toSheets(make("purchases"));
  expect(sheet.rows).toHaveLength(4);
  expect(sheet.rows[1].slice(0, 2)).toEqual(["2026-05-15", "=1+1"]);
  const file = new TextDecoder().decode(xlsx([sheet]));
  expect(file).toContain(`<c r="A2" s="2"><v>46157</v></c>`);
  expect(file).toContain(`<c r="B2" s="0" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>`);
  expect(file).not.toContain("<f>");
  expect([columnName(0), columnName(25), columnName(26)]).toEqual(["A", "Z", "AA"]);
  expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
});
