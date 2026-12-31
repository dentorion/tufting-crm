import { expect, test } from "vitest";
import { hasWords, byName, cleanName, isAlikeName, isSimilarName, sameName } from "./names";

test("одно и то же название: регистр, пробелы, «ё», тире и запись букв не важны", () => {
  for (const [a, b] of [
    ["Латексный клей", "латексный КЛЕЙ"],
    [" Тёмно  синий", "темно\u00a0синий"],
    ["Клей-спрей", "Клей–спрей"],
    ["Белый", "белый".normalize("NFD")],
    ["Norway", "Nor\u200bway"],
  ])
    expect(sameName(a, b), `${a} = ${b}`).toBe(true);
  expect(cleanName(" Две\u00a0 рамы\u200b ")).toBe("Две рамы");
});

test("возможно, тот же ковёр: общее слово или другая запись", () => {
  for (const [a, b] of [
    ["Рыжий лис", "лис"],
    ["Белый Кит", "БелыйКит"],
    ["Робот Hello bot", "hello bot"],
    ["Синяя волна", "Синяя волна + якорь"],
  ])
    expect(isAlikeName(a, b), `${a} ~ ${b}`).toBe(true);
  for (const [a, b] of [
    ["Рыжий лис", "Лисичка"],
    ["Гном и гриб", "Лис и луна"],
    ["Якорь", ""],
  ])
    expect(isAlikeName(a, b), `${a} ≠ ${b}`).toBe(false);
});

test("похожие названия не одинаковые, но о них спрашивают", () => {
  for (const [a, b] of [
    ["YarnArt", "Yarn Art"],
    ["30", "030"],
    ["30", "№ 30"],
    ["синий", "cиний"], // вторая «c» латинская
  ]) {
    expect(sameName(a, b), `${a} ≠ ${b}`).toBe(false);
    expect(isSimilarName(a, b), `${a} ~ ${b}`).toBe(true);
  }
  for (const [a, b] of [
    ["30", "300"],
    ["1/2", "12"],
    ["1,05", "1,5"],
    ["Полотно", "Полотно для тафтинга"],
    ["30", "30"],
  ])
    expect(isSimilarName(a, b), `${a} и ${b}`).toBe(false);
});

test("списки идут по алфавиту: строчные рядом с заглавными, номера по величине", () => {
  const list = ["яркая", "Рама 10", "ёлка", "Рама 2", "Большая", "Жёлтая"].map((name) => ({ name }));
  expect(list.sort(byName).map((x) => x.name)).toEqual(["Большая", "ёлка", "Жёлтая", "Рама 2", "Рама 10", "яркая"]);
});

test("поиск по словам: порядок, регистр и «ё» не важны, пустой подходит всему", () => {
  expect(hasWords("Зелёный Кот, для отзывов", "отзыв ЗЕЛЕН")).toBe(true);
  expect(hasWords("Зелёный кот", "кот лис")).toBe(false);
  expect(hasWords("Зелёный кот", "  ")).toBe(true);
});
