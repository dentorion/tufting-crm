import { expect, test } from "vitest";
import type { MaterialKind } from "../../shared/domain";
import type { State } from "../../shared/types";
import { newId } from "./api";
import { optNum } from "./format";
import { planLine } from "./stock";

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

test("пряжа: начатый моток считается за один, взятый в работу не считается", () => {
  const skein = (state: string, weight_g: number) => ({ yarn_id: "y", state, weight_g, full_g: 100 });
  const s = {
    yarns: [{ id: "y", color: "Белый", model: "Bulky" }],
    materials: [],
    skeins: [skein("shelf", 100), skein("shelf", 7), skein("rug", 100)],
  } as unknown as State;
  expect(planLine(s, { id: "r", yarn_id: "y", material_id: null, min_qty: 2, order_qty: null })).toMatchObject({
    have: 2,
    low: true,
    order: 1,
    name: "Белый, Bulky",
  });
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
  expect(JSON.stringify({ a: optNum(" ", 100), b: optNum("12,5", 100), c: optNum("abc") })).toBe('{"b":1250,"c":null}');
});

test("номер закупки подходит серверу", () => {
  expect(newId()).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
});
