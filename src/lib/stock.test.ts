import { expect, test } from "vitest";
import type { MaterialKind, RugStage } from "../../shared/domain";
import { reportOn, salesSum } from "../../shared/report";
import type { State } from "../../shared/types";
import { optExact } from "./format";
import { RUG_VIEWS } from "./links";
import { isInPeriod } from "./period";
import { goneOn, goneRugs, knownYarns, planLine, rugsAt, yarnProgress } from "./stock";

const line = (kind: MaterialKind, qty: number, min_qty: number, order_qty: number | null = null) =>
  planLine({ yarns: [], skeins: [], materials: [{ id: "m", kind, name: "М", qty }] } as unknown as State, {
    id: "r",
    yarn_id: null,
    material_id: "m",
    min_qty,
    order_qty,
  });

test("минимум или меньше — пора заказать; совет поднимает остаток выше минимума целыми единицами", () => {
  expect(line("stick", 6, 5)).toMatchObject({ low: false });
  expect(line("stick", 5, 5)).toMatchObject({ low: true, order: 1 });
  expect(line("stick", 0, 0)).toMatchObject({ low: true, order: 1 });
  expect(line("canvas", 0, 15000)).toMatchObject({ low: true, order: 20000 });
  expect(line("spray", 50, 150)).toMatchObject({ low: true, order: 200 });
  expect(line("stick", 5, 20, 100).order).toBe(100);
});

test("пряжа в плане: нетронутый моток считается всегда, начатый только больше 50 г, взятый в работу не считается", () => {
  const skein = (weight_g: number, full_g = 100, state = "shelf") => ({ yarn_id: "y", state, weight_g, full_g });
  const have = (...skeins: object[]) => {
    const yarns = [{ id: "y", brand: "YarnArt", model: "Bulky", color: "Белый" }],
      s = { yarns, materials: [], skeins } as unknown as State,
      { have, scraps } = planLine(s, { id: "r", yarn_id: "y", material_id: null, min_qty: 2, order_qty: null });
    return [have, scraps];
  };
  expect(have(skein(50))).toEqual([0, 1]);
  expect(have(skein(51))).toEqual([1, 0]);
  expect(have(skein(50, 50))).toEqual([1, 0]);
  expect(have(skein(100), skein(100), skein(100), skein(20), skein(58), skein(100, 100, "rug"))).toEqual([4, 1]);
});

test("убранная из списка пряжа остаётся в выборе, если есть мотки или окно открыли для неё", () => {
  const s = {
    yarns: ["listed", "gone", "left"].map((id) => ({ id, removed: id === "listed" ? 0 : 1 })),
    skeins: [{ yarn_id: "left" }],
  } as unknown as State;
  const ids = (...also: string[]) => knownYarns(s, ...also).map((y) => y.id);
  expect(ids()).toEqual(["listed", "left"]);
  expect(ids("gone")).toEqual(["listed", "gone", "left"]);
});

test("клей-основа: план считает банки, начатая идёт за одну", () => {
  const can = { material_id: "m" };
  const s = {
    yarns: [],
    materials: [{ id: "m", kind: "glue", name: "Клей", qty: 5300 }],
    glue_cans: [can, can, { material_id: "другой" }],
  } as unknown as State;
  const rule = { id: "r", yarn_id: null, material_id: "m", min_qty: 2, order_qty: null };
  expect(planLine(s, rule)).toMatchObject({ have: 2, low: true, order: 1 });
});

test("пустое необязательное поле не отправляется, неверное становится null", () => {
  expect(JSON.stringify({ a: optExact(" ", 100), b: optExact("12,5", 100), c: optExact("abc") })).toBe(
    '{"b":1250,"c":null}',
  );
});

test("каждый ковёр после рамы ровно в одном списке, выставленный на продажу уже не среди готовых", () => {
  const rug = (id: string, stage: RugStage, listed = 0) => ({ id, stage, listed });
  const s = {
    rugs: [
      rug("набивается", "tufting"),
      rug("набит", "tufted"),
      rug("ждёт", "wait_shear"),
      rug("готов", "ready"),
      rug("продаётся", "ready", 1),
      rug("продан", "sold", 1),
      rug("испорчен", "scrapped"),
    ],
  } as unknown as State;
  expect(RUG_VIEWS.map((view) => rugsAt(s, view).map((r) => r.id))).toEqual([
    ["ждёт"],
    [],
    ["готов"],
    ["продаётся"],
    ["продан"],
    [],
  ]);
  expect(rugsAt(s, "tufting", "tufted")).toHaveLength(2);
});

test("пряжа у ковров полотна: не брали, ещё в работе, сдана", () => {
  const rug = (id: string, yarn_g = 0) => ({ id, yarn_g }) as State["rugs"][number],
    s = { skeins: [{ rug_id: "взяли" }, { rug_id: "взяли" }, { rug_id: null }] } as State;
  expect(yarnProgress(s, [rug("пусто")])).toEqual({ inWork: 0, untouched: 1 });
  expect(yarnProgress(s, [rug("взяли"), rug("пусто")])).toEqual({ inWork: 2, untouched: 1 });
  expect(yarnProgress(s, [rug("сдали", 120)])).toEqual({ inWork: 0, untouched: 0 });
});

test("продано за месяц: на «Главной» и в списке «Проданные» одна сумма, соседние месяцы и возвраты не попадают", () => {
  const rug = (stage: RugStage, sold_on: string | null, sold_price: number | null) => ({ stage, sold_on, sold_price });
  const s = {
    rugs: [
      rug("sold", "2026-11-30", 100),
      rug("sold", "2026-12-01", 2000),
      rug("sold", "2026-12-31", 30000),
      rug("sold", "2027-01-01", 400000),
      rug("ready", null, null),
    ],
    ...{ sales: [], purchases: [], materials: [], ads: [] },
  } as unknown as State;
  const inList = goneRugs(s, "sold").filter((r) => isInPeriod(goneOn(r), "2026-12"));
  expect(salesSum(inList)).toBe(32000);
  expect(reportOn(s, (day) => isInPeriod(day, "2026-12"))).toMatchObject({ sales: 32000, sold: 2, balance: 32000 });
});
