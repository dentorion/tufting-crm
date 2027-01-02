import { expect, test } from "vitest";
import { act, buy, d, env, stretched } from "./testing";

test("магазин: ссылка обязательна онлайн, материалы обязательны всегда", async () => {
  const shop = { name: "Лавка", platform: "offline", kinds: ["glue", "yarn"], comment: "Скидка по средам" };
  expect((await act("shop.add", { ...shop, platform: "site" })).error).toBe("bad_url");
  expect((await act("shop.add", { ...shop, kinds: [] })).error).toBe("choose_kinds");
  let s = await act("shop.add", shop);
  expect(s.shops[0]).toMatchObject({ url: "", kinds: "yarn,glue", comment: "Скидка по средам" });
  s = await act("shop.edit", { ...shop, shop_id: s.shops[0].id, platform: "site", url: "https://example.com" });
  expect(s.shops[0]).toMatchObject({ platform: "site", url: "https://example.com" });
});

test("закупка из нескольких товаров: правка цены и количества, удаление, отмена", async () => {
  const purchase_id = crypto.randomUUID(),
    head = { purchase_id, date: d };
  const yarn = {
    ...head,
    kind: "yarn",
    brand: "Б",
    model: "Bulky",
    color: "Мята",
    hex: "#88ccaa",
    skein_g: 100,
    skein_m: 100,
  };
  await act("item.add", { ...yarn, qty: 3, total: 3000 });
  let s = await act("item.add", { ...head, kind: "tool", name: "Ножницы", qty: 1, total: 500 });
  const pur = () => s.purchases.find((x: any) => x.id === purchase_id);
  expect(pur().items).toHaveLength(2);
  const [wool, tool] = pur().items,
    mine = () => s.skeins.filter((k: any) => k.yarn_id === wool.yarn_id);

  // Ковёр израсходовал половину мотка, второй моток у него в работе.
  const canvas_id = await stretched();
  s = await act("rug.add", { canvas_id, name: "Цена", width_cm: 1, length_cm: 1 });
  const rug = () => s.rugs.find((r: any) => r.name === "Цена"),
    rug_id = rug().id;
  const ids = mine()
    .slice(0, 2)
    .map((k: any) => k.id);
  await act("skein.take", { rug_id, skein_ids: [ids[0]] });
  await act("skein.return", { rug_id, yarns: [{ yarn_id: wool.yarn_id, full_g: 100, whole: 0, left: [50] }] });
  s = await act("skein.take", { rug_id, skein_ids: [ids[1]] });
  expect(rug().cost).toBe(500);

  const edit = { ...yarn, item_id: wool.id, yarn_id: wool.yarn_id };
  s = await act("item.edit", { ...edit, color: "Мятный", qty: 3, total: 6000 });
  expect(rug().cost).toBe(1000);
  expect(s.yarns.find((y: any) => y.id === wool.yarn_id).color).toBe("Мятный");
  expect((await act("item.edit", { ...edit, qty: 1, total: 6000 })).error).toBe("item_used");
  expect((await act("item.edit", { ...edit, skein_g: 50, qty: 3, total: 6000 })).error).toBe("skein_g_used");
  expect((await act("item.remove", { item_id: wool.id })).error).toBe("item_used");
  s = await act("item.edit", { ...edit, qty: 2, total: 4000 });
  expect(mine()).toHaveLength(2);
  s = await act("item.edit", { ...edit, qty: 4, total: 8000 });
  expect(mine()).toHaveLength(4);

  // Инструмент заменили новым товаром, потом удалили: старые названия не остаются в списках.
  s = await act("item.edit", { ...head, item_id: tool.id, kind: "tool", name: "Нож", qty: 2, total: 700 });
  expect(s.materials.filter((m: any) => m.kind === "tool").map((m: any) => [m.name, m.qty])).toEqual([["Нож", 2]]);
  const before = pur();
  s = await act("item.remove", { item_id: tool.id });
  expect([pur().items.length, s.materials.some((m: any) => m.kind === "tool")]).toEqual([1, false]);
  s = await act("undo", { seq: s.events[0].seq });
  expect(pur()).toEqual(before);
  s = await act("purchase.edit", { purchase_id, date: "2026-12-20" });
  expect(pur().bought_on).toBe("2026-12-20");
});

test("правка материала пересчитывает списанное, удаление последнего товара убирает закупку", async () => {
  const purchase_id = crypto.randomUUID(),
    head = { purchase_id, date: d, kind: "canvas" };
  let s = await act("item.add", { ...head, name: "Лён", qty: 200, total: 0 });
  const item = s.purchases.find((x: any) => x.id === purchase_id).items[0],
    edit = { ...head, item_id: item.id, material_id: item.material_id, name: "Лён" };
  const left = () => s.materials.find((m: any) => m.id === item.material_id);
  s = await act("frame.add", { name: "Мини", width_cm: 10, length_cm: 10, work_w_cm: 5, work_l_cm: 5 });
  s = await act("canvas.stretch", {
    frame_id: s.frames.find((f: any) => f.name === "Мини").id,
    number: 900,
    date: d,
    material_id: item.material_id,
  });
  s = await act("item.edit", { ...edit, qty: 200, total: 1000 });
  const cost = await env.DB.prepare("SELECT cost FROM moves WHERE material_id = ? AND qty < 0")
    .bind(item.material_id)
    .first();
  expect(cost.cost).toBe(-500);
  expect((await act("item.edit", { ...edit, qty: 99, total: 1000 })).error).toBe("item_used");
  expect((await act("item.remove", { item_id: item.id })).error).toBe("item_used");
  s = await act("item.edit", { ...edit, qty: 100, total: 1000 });
  expect(left().qty).toBe(0);
  const second = crypto.randomUUID();
  s = await act("item.add", { purchase_id: second, date: d, kind: "tool", name: "Игла", qty: 1, total: 1 });
  s = await act("item.remove", { item_id: s.purchases.find((x: any) => x.id === second).items[0].id });
  expect(s.purchases.some((x: any) => x.id === second)).toBe(false);
});

test("материал с тем же названием это он же", async () => {
  const purchase_id = crypto.randomUUID(),
    head = { purchase_id, date: d, kind: "glue", qty: 1, can_g: 3000, total: 100 };
  await act("item.add", { ...head, name: "Латекс Про" });
  await act("item.add", { ...head, name: " латекс  про " });
  let s = await act("item.add", { ...head, name: "Другой клей" });
  const glues = () => s.materials.filter((m: any) => ["Латекс Про", "Другой клей"].includes(m.name)),
    items = () => s.purchases.find((x: any) => x.id === purchase_id).items;
  const latex = glues().find((m: any) => m.name === "Латекс Про"),
    other = items().find((i: any) => i.material_id !== latex.id);
  expect(glues()).toHaveLength(2);
  expect(latex.qty).toBe(6000);
  // Переименовать в уже занятое название нельзя: получились бы два одинаковых материала.
  const rename = { ...head, item_id: other.id, material_id: other.material_id, name: "ЛАТЕКС ПРО" };
  expect((await act("item.edit", rename)).error).toBe("material_exists");
  // При правке ввели заново то же название: товар остаётся тем же и не пропадает.
  s = await act("item.edit", { ...head, item_id: other.id, name: "другой клей", total: 200 });
  expect(items().find((i: any) => i.id === other.id)).toMatchObject({ material_id: other.material_id, total: 200 });
});

test("материал из плана закупки не пропадает вместе с удалённой закупкой", async () => {
  const purchase_id = crypto.randomUUID();
  let s = await act("item.add", { purchase_id, date: d, kind: "stick", name: "Палочки", qty: 10, total: 100 });
  const { id, material_id } = s.purchases.find((x: any) => x.id === purchase_id).items[0];
  await act("plan.add", { material_id, min_qty: 5 });
  s = await act("item.remove", { item_id: id });
  expect(s.materials.find((m: any) => m.id === material_id).qty).toBe(0);
  s = await buy({
    kind: "tool",
    name: "Ножницы",
    qty: 1,
    total: 1,
  });
  expect(
    (await act("plan.add", { material_id: s.materials.find((m: any) => m.kind === "tool").id, min_qty: 1 })).error,
  ).toBe("bad_input");
});

test("дата должна существовать в календаре", async () => {
  const tool = { kind: "tool", name: "Линейка", qty: 1, total: 1 };
  for (const date of ["2026-02-31", "2026-13-01", "24.12.2026", "", null])
    expect((await buy({ ...tool, date })).error).toBe("bad_input");
  expect((await buy({ ...tool, date: "2028-02-29" })).error).toBeUndefined();
});

test("магазин удалили: в старой закупке он остаётся, в новой его не выбрать, добавили снова: он же", async () => {
  const shop = { name: "Временный", platform: "offline", kinds: ["glue"], comment: "" },
    find = (s: any) => s.shops.find((x: any) => x.name === shop.name);
  const { id: shop_id } = find(await act("shop.add", shop)),
    bought = { purchase_id: crypto.randomUUID(), date: d, shop_id },
    item = { kind: "tool", name: "Линейка", qty: 1, total: 500 };
  await act("item.add", { ...bought, ...item });
  let s = await act("shop.remove", { shop_id });
  expect(find(s)).toMatchObject({ id: shop_id, removed: 1 });
  expect((await act("shop.remove", { shop_id })).error).toBe("not_found");
  s = await act("purchase.edit", { ...bought, comment: "дата та же" });
  expect(s.purchases.find((x: any) => x.id === bought.purchase_id)).toMatchObject({ shop_id, comment: "дата та же" });
  expect((await act("item.add", { ...bought, ...item, purchase_id: crypto.randomUUID() })).error).toBe("not_found");
  s = await act("shop.add", { ...shop, comment: "снова" });
  expect(find(s)).toMatchObject({ id: shop_id, removed: 0, comment: "снова" });
  s = await act("shop.remove", { shop_id });
  s = await act("undo", { seq: s.events[0].seq });
  expect(find(s)).toMatchObject({ id: shop_id, removed: 0 });
});
