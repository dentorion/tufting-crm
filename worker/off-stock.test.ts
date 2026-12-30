import { expect, test } from "vitest";
import { act, buy, d, get, YARN, yarnPrice } from "./testing";

const stock = (s: any) => [s.skeins, s.glue_cans, s.materials.map((m: any) => [m.name, m.qty]), s.writeoffs];

test("закупка не на складе: видна в суммах и средней цене, остатки не меняет", async () => {
  let s = await buy({ ...YARN, qty: 2, total: 2000 });
  s = await buy({ kind: "glue", name: "Клей", qty: 1, can_g: 5000, total: 100 });
  s = await buy({ kind: "stick", name: "Палочки", qty: 10, total: 100 });
  const before = stock(s),
    purchase_id = crypto.randomUUID(),
    head = { purchase_id, date: d, off_stock: true },
    items = () => s.purchases.find((p: any) => p.id === purchase_id)?.items;
  expect(yarnPrice(s)).toBe(1000);

  s = await act("item.add", { ...head, ...YARN, qty: 2, total: 4000 });
  s = await act("item.add", { ...head, kind: "glue", name: "Клей", qty: 1, can_g: 4000, total: 5000 });
  // Закупка уже записана «не на складе»: другой ответ окна этого не меняет.
  s = await act("item.add", { ...head, off_stock: false, kind: "stick", name: "Палочки", qty: 170, total: 1999 });
  expect(stock(s)).toEqual(before);
  expect(yarnPrice(s)).toBe(1500);
  expect(items().map((i: any) => [i.qty, i.total, i.can_g, i.skein_g])).toEqual([
    [2, 4000, null, 100],
    [1, 5000, 4000, null],
    [170, 1999, null, null],
  ]);

  const [yarn, glue, stick] = items();
  const edit = { ...head, ...YARN, item_id: yarn.id, yarn_id: yarn.yarn_id };
  s = await act("item.edit", { ...edit, skein_g: 50, qty: 4, total: 4000 });
  s = await act("item.edit", { ...head, item_id: glue.id, material_id: glue.material_id, kind: "glue", name: "Клей", qty: 3, can_g: 1000, total: 1 }); // prettier-ignore
  // Вместо палочек выбрали пряжу.
  s = await act("item.edit", { ...head, item_id: stick.id, kind: "yarn", yarn_id: yarn.yarn_id, qty: 1, total: 0 });
  expect(stock(s)).toEqual(before);
  expect(items()[0]).toMatchObject({ qty: 4, skein_g: 50 });
  for (const i of items()) s = await act("item.remove", { item_id: i.id });
  expect(items()).toBeUndefined();
  s = await act("undo", { seq: s.events[0].seq });
  expect(items()).toHaveLength(1);
  expect(stock(await get())).toEqual(before);

  s = await buy({ ...YARN, qty: 1, total: 1000 });
  expect(s.skeins).toHaveLength(3);
});
