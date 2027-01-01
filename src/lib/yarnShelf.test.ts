import { expect, test } from "vitest";
import type { Skein, Yarn } from "../../shared/types";
import { byGradient, foundByColor, shelfGroups, type ShelfOrder } from "./yarnShelf";

const yarn = (color: string, hex: string, model = "Bulky", brand = "Альфа") =>
  ({ id: `${model} ${color}`, brand, model, color, hex }) as Yarn;
const skein = (y: Yarn, weight_g: number, state = "shelf") =>
  ({ id: `${y.id} ${weight_g}`, yarn_id: y.id, weight_g, full_g: 100, state }) as Skein;
const colors = (list: Yarn[]) => list.map((y) => y.color);

test("градиент: нейтральные от белого к чёрному, дальше оттенки по кругу, порядок на входе не важен", () => {
  const yarns = [
    yarn("белый", "#ffffff"),
    yarn("серый", "#969696"),
    yarn("чёрный", "#101010"),
    yarn("красный", "#d02020"),
    yarn("жёлтый", "#ffd91a"),
    yarn("зелёный", "#2f8a4c"),
    yarn("синий", "#2456a8"),
    yarn("фиолетовый", "#74429a"),
    yarn("розовый", "#f050a0"),
  ];
  expect(colors(byGradient([...yarns].reverse()))).toEqual(colors(yarns));
  const same = [yarn("10", "#2456a8"), yarn("9", "#2456a8")];
  expect(colors(byGradient(same))).toEqual(["9", "10"]);
});

test("поиск: нули и пробелы не важны, точный номер первый", () => {
  const list = ["033", "3385", "1033", "33", "04", "40", "098"],
    find = (query: string) => foundByColor(list, query, (x) => x);
  expect(find("33")).toEqual(["033", "33", "3385", "1033"]);
  expect(find(" 0 4")).toEqual(["04", "40"]);
  expect(find("4")).toEqual(find("04"));
  expect(find("777")).toEqual([]);
  expect(find("  ")).toEqual(list);
  expect(foundByColor(["0", "10"], "0", (x) => x)).toEqual(["0", "10"]);
});

test("полки: группы, количество, поиск вместе с порядком, пустых нет", () => {
  const light = yarn("217", "#ffffff"),
    dark = yarn("5", "#202020"),
    other = yarn("217", "#3a261d", "Norway"),
    foreign = yarn("21", "#ff0000", "Soft", "Бета"),
    gone = yarn("2", "#00ff00");
  const yarns = [dark, foreign, gone, other, light],
    skeins = [skein(light, 40), skein(dark, 90), skein(other, 100), skein(foreign, 30), skein(gone, 50, "rug")];
  const view = (order: ShelfOrder, query?: string) =>
    shelfGroups(yarns, skeins, order, query).map((g) => [g.title, g.shelves.map((x) => x.yarn.id)]);
  expect(view("model")).toEqual([
    ["Альфа Bulky", ["Bulky 217", "Bulky 5"]],
    ["Альфа Norway", ["Norway 217"]],
    ["Бета Soft", ["Soft 21"]],
  ]);
  expect(view("brand")).toEqual([
    ["Альфа", ["Bulky 217", "Norway 217", "Bulky 5"]],
    ["Бета", ["Soft 21"]],
  ]);
  expect(view("amount")).toEqual([[undefined, ["Norway 217", "Bulky 5", "Bulky 217", "Soft 21"]]]);
  expect(view("amount", "21")).toEqual([[undefined, ["Soft 21", "Norway 217", "Bulky 217"]]]);
  expect(view("model", "217")).toEqual([[undefined, ["Bulky 217", "Norway 217"]]]);
  expect(view("color", "2")).toHaveLength(1);
  expect(view("model", "999")).toEqual([]);
});
