import { expect, test } from "vitest";
import { colorCode, parseColor } from "./color";

test("код цвета: с решёткой и без, короткий и полный, неполный не подходит", () => {
  for (const text of ["#1af", "1AF", " #11aaFF ", "11AAff"]) expect(parseColor(text), text).toEqual([17, 170, 255]);
  for (const text of ["", "#", "#12", "#1234", "#12345", "#1234567", "белый", "#ggg"])
    expect(parseColor(text), text).toBeNull();
  expect(colorCode([254.6, 0, 9.4])).toBe("#FF0009");
  expect(parseColor(colorCode([17, 170, 255]))).toEqual([17, 170, 255]);
});
