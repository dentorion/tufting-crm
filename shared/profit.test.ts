import { expect, test } from "vitest";
import { profitOf, profitsOn } from "./profit";
import type { Rug, State } from "./types";

const rug = (id: string, more: object = {}) => ({
  ...{ id, name: id, stage: "sold", canvas_id: null, own_cost: null, sold_on: "2026-05-05", home_on: null },
  ...{ has_backing: 0, scrap_backing: 0, area_cm2: null, width_cm: 40, length_cm: 50 },
  ...more,
});
const sale = (rug_id: string, price: number, more: object = {}) => ({
  ...{ rug_id, price, fee: null, shipping: null, returned_on: null },
  ...more,
});
const ad = (rug_id: string | null, cost: number, status = "finished") => ({ rug_id, cost, status });
const used = (rug_id: string, cost: number | null, more: object = {}) => ({ rug_id, yarn_id: "y", cost, ...more });
const state = (more: object) =>
  ({
    ...{ rugs: [], sales: [], ads: [], rug_usage: [], writeoffs: [], canvases: [], purchases: [], rug_norms: [] },
    materials: [{ id: "canvas", kind: "canvas" }],
    ...more,
  }) as unknown as State;
const of = (s: State, id: string) => profitOf(s, s.rugs.find((r) => r.id === id) as Rug);
const always = () => true;

test("цена без материалов, комиссии, доставки и оплаченной рекламы этого ковра", () => {
  const s = state({
    rugs: [rug("a", { own_cost: 9_000 }), rug("b", { own_cost: 1 })],
    sales: [sale("a", 35_000, { fee: 1_500, shipping: 2_000 }), sale("b", 100)],
    ads: [ad("a", 700), ad("a", 300, "active"), ad("a", 5_000, "cancelled"), ad("a", 5_000, "planned"), ad(null, 900)],
  });
  expect(of(s, "a")).toMatchObject({ fee: 1_500, shipping: 2_000, ads: 1_000, total: 21_500, isApprox: true });
  expect(of(s, "a")!.materials).toMatchObject({ total: 9_000, isMemory: true });
  expect(of(s, "b")).toMatchObject({ fee: null, ads: 0, total: 99 });
});

test("расход не указан, без цены или без пряжи: прибыль неизвестна", () => {
  const rugs = ["нет", "без цены", "без пряжи", "есть"].map((id) => rug(id)),
    s = state({
      rugs,
      sales: rugs.map((r) => sale(r.id, 10_000)),
      rug_usage: [
        used("без цены", 500),
        used("без цены", null, { yarn_id: "z" }),
        used("без пряжи", 300, { yarn_id: null, kind: "backing" }),
        used("есть", 4_000),
        used("есть", 300, { yarn_id: null, kind: "backing" }),
      ],
    });
  for (const id of ["нет", "без цены", "без пряжи"])
    expect(of(s, id), id).toMatchObject({ materials: null, total: null });
  // У ковра без рамы общие материалы не посчитать никогда, поэтому прибыль примерная.
  expect(of(s, "есть")).toMatchObject({ total: 5_700, isApprox: true });
  expect(of(s, "есть")!.materials!.missing).toEqual(["canvas", "glue", "spray"]);
});

test("ковёр с рамы: точная прибыль, когда известно всё, и указанная пряжа вместе с долей полотна", () => {
  const off = (material_id: string | null, cost: number, link: object) => ({
    ...{ material_id, yarn_id: material_id ? null : "y", qty: 1, cost, rug_id: null, canvas_id: null },
    ...link,
  });
  const records = {
    rugs: [rug("a", { canvas_id: "c" })],
    sales: [sale("a", 20_000)],
    canvases: [{ id: "c", glue_cost: null, spray_cost: 1_100 }],
    materials: ["canvas", "glue"].map((kind) => ({ id: kind, kind })),
  };
  const shared = [off("canvas", 1_823, { canvas_id: "c" }), off("glue", 1_000, { canvas_id: "c" })];
  const full = state({ ...records, writeoffs: [...shared, off(null, 3_000, { rug_id: "a" })] });
  // Спрей всегда по норме, поэтому «примерно».
  expect(of(full, "a")).toMatchObject({ total: 20_000 - 1_823 - 1_000 - 1_100 - 3_000, isApprox: true });
  expect(of(state({ ...records, writeoffs: shared }), "a")!.total).toBeNull();
  const told = state({ ...records, writeoffs: shared, rug_usage: [used("a", 2_000)] });
  expect(of(told, "a")).toMatchObject({ total: 20_000 - 1_823 - 1_000 - 1_100 - 2_000 });
  expect(of(told, "a")!.materials!.missing).toEqual([]);
});

test("возврат, подарок и взятый домой: прибыли нет. Доставка возвращённой продажи в новую не входит", () => {
  const back = sale("a", 30_000, { fee: 900, shipping: 1_800, returned_on: "2026-04-04" });
  const made = (stage: string, sales: object[]) =>
    state({ rugs: [rug("a", { stage, own_cost: 5_000 })], sales, ads: [ad("a", 400)] });
  expect(of(made("ready", [back]), "a")).toBeNull();
  for (const stage of ["gifted", "scrapped"]) expect(of(made(stage, []), "a")).toBeNull();
  // Реклама до возврата остаётся: она потрачена на этот ковёр.
  expect(of(made("sold", [back, sale("a", 25_000, { shipping: 1_000 })]), "a")).toMatchObject({
    ...{ price: 25_000, fee: null, shipping: 1_000, ads: 400, total: 18_600 },
  });
});

test("рапорт: только период, только известные, края без повторов", () => {
  const make = (costs: (number | null)[]) =>
    state({
      rugs: costs.map((own_cost, i) => rug(`${i}`, { own_cost, sold_on: `2026-0${i + 1}-01` })),
      sales: costs.map((_, i) => sale(`${i}`, 1_000)),
    });
  const names = (list: { rug: Rug }[]) => list.map((x) => x.rug.name).join("");
  const all = profitsOn(make([100, 200, 300, null, 500, 600, 700, 1_800]), always);
  expect(all).toMatchObject({ sold: 8, count: 7, total: 2_800, average: 400, isApprox: true });
  expect([names(all.best), names(all.worst)]).toEqual(["012", "765"]);
  const few = profitsOn(make([100, 200, 300]), always);
  expect([names(few.best), names(few.worst)]).toEqual(["01", "2"]);
  expect(profitsOn(make([100, 200, 300]), (day) => day < "2026-02")).toMatchObject({ sold: 1, count: 1, worst: [] });
  expect(profitsOn(make([null]), always)).toMatchObject({ sold: 1, count: 0, average: null, best: [], worst: [] });
});
