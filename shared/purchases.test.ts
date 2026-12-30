import { expect, test } from "vitest";
import { spentOn } from "./purchases";
import type { Purchase } from "./types";

test("из смешанной закупки в сумму по материалу идут только его товары", () => {
  const yarn = (total: number) => ({ yarn_id: "y", material_id: null, total }),
    glue = (total: number) => ({ yarn_id: null, material_id: "g", total });
  const purchases = [{ items: [yarn(1010), glue(2020)] }, { items: [yarn(5)] }, { items: [glue(300)] }] as Purchase[];
  expect(spentOn(purchases)).toBe(3335);
  expect(spentOn(purchases, (i) => i.yarn_id !== null)).toBe(1015);
  expect(spentOn([])).toBe(0);
});
