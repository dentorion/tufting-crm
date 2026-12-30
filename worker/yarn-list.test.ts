// Известная пряжа: начальный список из yarn.sql, закупки и правка списка.
import { beforeAll, expect, test } from "vitest";
import { act, buy, get, runSql, YARN, yarnPrice } from "./testing";

const fillList = () => runSql("yarn.sql");
beforeAll(fillList);

const NEW = { ...YARN, brand: "YarnArt", model: "Norway", color: "999", color_name: "лимонный" };
const find = (s: any, color: string) => s.yarns.find((y: any) => y.color === color);

test("в новой базе 64 цвета и ни одного мотка, повторный запуск ничего не добавляет", async () => {
  await fillList();
  const s = await get();
  expect(s.yarns).toHaveLength(64);
  expect([s.brands.length, s.models.length]).toEqual([4, 5]);
  expect([s.skeins, s.purchases, s.minimums, yarnPrice(s)]).toEqual([[], [], [], null]);
  expect(find(s, "08217")).toMatchObject({ brand: "Red Heart", model: "Soft", color_name: "желтый яркий" });
  expect(["033", "000"].every((c) => find(s, c))).toBe(true);
});

test("новая пряжа из закупки попадает в список и остаётся в нём, известная не повторяется", async () => {
  let s = await buy({ ...NEW, qty: 2, total: 2000 });
  expect(s.yarns).toHaveLength(65);
  s = await act("item.remove", { item_id: s.purchases[0].items[0].id });
  expect([s.yarns.length, s.skeins.length]).toEqual([65, 0]);

  // Ввели известную руками, цвет словами не указали: он остаётся.
  s = await buy({ ...NEW, brand: "yarnart", color: "30", color_name: "", qty: 1, total: 100 });
  expect(s.yarns).toHaveLength(65);
  expect(find(s, "30").color_name).toBe("черный");
  // Выбрали из списка, моток другого веса.
  s = await buy({ kind: "yarn", yarn_id: find(s, "843").id, skein_g: 50, qty: 3, total: 300 });
  expect(s.yarns).toHaveLength(65);
  expect(s.skeins.filter((k: any) => k.yarn_id === find(s, "843").id).map((k: any) => k.full_g)).toEqual([50, 50, 50]);
});

test("цвет в списке добавляют, правят и убирают, купленная пряжа от удаления не меняется", async () => {
  let s = await get();
  const model_id = s.models.find((m: any) => m.name === "Norway").id,
    color = { hex: "#112233", color_name: "ночь" };
  expect((await act("color.add", { ...color, model_id, color: "30" })).error).toBe("name_taken");
  expect((await act("color.add", { ...color, model_id, color: "030" })).error).toBe("similar_name");
  s = await act("color.add", { ...color, model_id, color: "777" });
  const { id } = find(s, "777");
  expect((await act("color.edit", { ...color, id, color: "30" })).error).toBe("name_taken");
  s = await act("color.edit", { ...color, id, color: "778" });
  expect(find(s, "778")).toMatchObject({ id, brand: "YarnArt", hex: "#112233" });
  s = await act("color.remove", { id });
  expect(find(s, "778")).toBeUndefined();

  const bought = find(s, "843");
  s = await act("color.remove", { id: bought.id });
  expect(find(s, "843").removed).toBe(1);
  expect(s.skeins.filter((k: any) => k.yarn_id === bought.id)).toHaveLength(3);
  // Купили снова: она опять в списке, той же записью.
  s = await buy({ ...NEW, color: "843", qty: 1, total: 100 });
  expect(find(s, "843")).toMatchObject({ id: bought.id, removed: 0 });
});
