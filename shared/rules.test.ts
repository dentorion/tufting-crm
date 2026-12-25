import { expect, test } from "vitest";
import { weigh } from "./glue";
import { settle } from "./returns";

const skein = (id: string, weight_g: number) => ({ id, full_g: 100, weight_g });
const left = (r: ReturnType<typeof settle>) => (r.error ? r.error : Object.fromEntries(r.left));

test("сдача пряжи: взяли 4 мотка, вернулись 1 целый и 58 г, остальное ушло в ковёр", () => {
  const four = ["a", "b", "c", "d"].map((id) => skein(id, 100));
  expect(settle(four, 1, [58])).toMatchObject({ used: 242 });
  expect(settle(four, 0, [])).toMatchObject({ used: 400 });
  expect(settle(four, 4, [])).toMatchObject({ used: 0 });
  expect(settle(four, 1, [58, 20, 7])).toMatchObject({ used: 215 });
  expect(left(settle(four, 5, []))).toBe("returned_too_many");
  expect(left(settle(four, 3, [10, 10]))).toBe("returned_too_many");
});

test("начатый моток: больше его веса вернуть нельзя, остаток достаётся самому лёгкому подходящему", () => {
  const taken = [skein("целый", 100), skein("начатый", 38)];
  expect(left(settle(taken, 1, [38]))).toEqual({ целый: 100, начатый: 38 });
  expect(left(settle(taken, 0, [30]))).toEqual({ целый: 0, начатый: 30 });
  expect(left(settle(taken, 1, [39]))).toBe("weight_too_big");
  // Порядок ввода не важен: большому остатку нужен целый моток.
  expect(left(settle(taken, 0, [20, 90]))).toEqual({ целый: 90, начатый: 20 });
  // Начатый моток целым не считается.
  expect(left(settle(taken, 2, []))).toBe("returned_too_many");
});

test("банка клея: тара из первого взвешивания, расход это до минус после", () => {
  const fresh = { full_g: 5000, left_g: 5000, tare_g: null },
    open = { full_g: 5000, left_g: 4000, tare_g: 300 };
  expect(weigh(fresh, 5300, 4300)).toEqual({ tare: 300, fix: 0, used: 1000, left: 4000 });
  expect(weigh(fresh, 5300, null)).toMatchObject({ used: 5000, left: 0 });
  expect(weigh(fresh, 4999, 4000)).toEqual({ error: "glue_before_low" });
  expect(weigh(open, 4300, 3800)).toEqual({ tare: 300, fix: 0, used: 500, left: 3500 });
  // Банка весит не столько, сколько в прошлый раз: разница поправляет остаток.
  expect(weigh(open, 4250, 3800)).toMatchObject({ fix: -50, used: 450, left: 3500 });
  expect(weigh(open, 4310, 3800)).toMatchObject({ fix: 10, used: 510 });
  expect(weigh(open, 4300, 4300)).toEqual({ error: "glue_after_high" });
  expect(weigh(open, 4300, 299)).toEqual({ error: "glue_after_low" });
  expect(weigh(open, 5301, 3800)).toEqual({ error: "glue_before_high" });
  expect(weigh(open, 300, null)).toEqual({ error: "glue_before_low" });
});
