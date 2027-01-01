import { expect, test } from "vitest";
import { shortModel, shortYarnName } from "./yarn";

test("короткое имя модели: первое слово целиком, остальные до буквы", () => {
  expect(shortModel("Merino Bulky")).toBe("Merino B.");
  expect(shortModel(" Super  Merino Bulky ")).toBe("Super M. B.");
  expect(shortModel("Norway")).toBe("Norway");
  expect(shortModel("")).toBe("");
});

test("короткое имя пряжи без фирмы, но не один номер", () => {
  expect(shortYarnName({ brand: "YarnArt", model: "Merino Bulky", color: "556" })).toBe("Merino B. 556");
  expect(shortYarnName({ brand: "Bester", model: "Puchatek", color: "04" })).toBe("Puchatek 04");
  expect(shortYarnName({ brand: "Bester", model: "", color: "04" })).toBe("Bester 04");
});
