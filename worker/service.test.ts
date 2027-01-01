import { expect, test } from "vitest";
import { exportDocument } from "../src/lib/export/document";
import { toSheets } from "../src/lib/export/sheets";
import { eventText } from "../src/lib/events";
import { materialFlows } from "../shared/materials";
import { TABLE_NAMES } from "../shared/exchange";
import { act, app, buy, d, env, get, runSql, user } from "./testing";

const SERVICE = { kind: "tool", service: true, total: 5000 };
const newHead = () => ({ purchase_id: crypto.randomUUID(), date: d });
const purchaseOf = (s: any, head: { purchase_id: string }) => s.purchases.find((p: any) => p.id === head.purchase_id);
/** Инструменты, которые есть на складе. */
const tools = (s: any) => s.materials.filter((m: any) => m.qty > 0).map((m: any) => [m.name, m.qty, m.value]);
const lastText = (s: any) => eventText(s.events[0]);

test("обслуживание: только деньги, склад не меняется даже при прямом запросе", async () => {
  const head = newHead();
  let s = await act("item.add", { ...head, ...SERVICE, qty: 7, off_stock: false, comment: "  Заточка ножниц " });
  const [item] = purchaseOf(s, head).items,
    { material_id } = item;
  expect(item).toMatchObject({ qty: 1, total: 5000 });
  expect(purchaseOf(s, head).comment).toBe("Заточка ножниц");
  expect(lastText(s)).toBe("Куплено «Обслуживание»: Заточка ножниц");
  expect(tools(s)).toEqual([]);
  const count = async (table: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()).n;
  expect(await count("moves")).toBe(0);

  // Завести остаток в обход закупки тоже нельзя.
  expect((await act("stock.recount", { material_id, was: 0, now: 3 })).error).toBeTruthy();
  const asTool = { kind: "tool", name: "Обслуживание", material_id, qty: 2, total: 1 };
  expect((await buy(asTool)).error).toBeTruthy();
  expect((await act("item.edit", { ...head, ...asTool, item_id: item.id })).error).toBeTruthy();
  expect((await buy({ ...SERVICE, kind: "glue" })).error).toBeTruthy();

  // Вторая закупка пишется под той же строкой, а инструмент с таким же названием это другая вещь.
  s = await buy({ ...SERVICE, total: 300 });
  expect(s.materials.filter((m: any) => m.service)).toHaveLength(1);
  s = await buy({ ...asTool, material_id: null, new_name: true, qty: 1 });
  expect(tools(s)).toEqual([["Обслуживание", 1, 1]]);
  const [flow] = materialFlows(s, { isIn: () => true, dayOf: () => d });
  expect(flow).toMatchObject({ kind: "tool", bought: { units: 1, total: 5301 } });
});

test("инструмент меняют на обслуживание и обратно, удаление убирает только деньги", async () => {
  const head = newHead();
  let s = await act("item.add", { ...head, kind: "tool", name: "Нож", qty: 2, total: 900 });
  const item_id = purchaseOf(s, head).items[0].id,
    before = tools(s),
    withoutKnife = before.filter(([name]: string[]) => name !== "Нож");
  s = await act("item.edit", { ...head, ...SERVICE, item_id });
  expect(tools(s)).toEqual(withoutKnife);
  expect(s.materials.some((m: any) => m.name === "Нож")).toBe(false);
  s = await act("undo", { seq: s.events[0].seq });
  expect(tools(s)).toEqual(before);

  await act("item.edit", { ...head, ...SERVICE, item_id });
  // Настоящих товаров в закупке нет, поэтому про склад можно решить заново.
  s = await act("item.edit", { ...head, off_stock: true, kind: "tool", name: "Нож", qty: 2, total: 900, item_id });
  expect([tools(s), purchaseOf(s, head).off_stock]).toEqual([withoutKnife, 1]);
  await act("item.edit", { ...head, ...SERVICE, item_id });
  s = await act("item.edit", { ...head, off_stock: false, kind: "tool", name: "Нож", qty: 2, total: 900, item_id });
  expect([tools(s), purchaseOf(s, head).off_stock]).toEqual([before, 0]);
  s = await act("item.add", { ...head, ...SERVICE, off_stock: true });
  expect([tools(s), purchaseOf(s, head).off_stock]).toEqual([before, 0]);

  const service = purchaseOf(s, head).items.find((i: any) => i.id !== item_id);
  s = await act("item.remove", { item_id: service.id });
  expect([tools(s), purchaseOf(s, head).items.length]).toEqual([before, 1]);
});

test("комментарий есть у любой закупки: правка видна в истории и отменяется", async () => {
  const head = newHead(),
    canvas = { kind: "canvas", name: "Лён", qty: 20_000, total: 4000 };
  let s = await act("item.add", { ...head, ...canvas, comment: "Большая скидка" });
  expect(lastText(s)).toBe("Куплено «Лён»: 2 м², Большая скидка");
  // Второй товар без комментария прежний не стирает.
  s = await act("item.add", { ...head, kind: "tool", name: "Игла", qty: 1, total: 100 });
  expect(purchaseOf(s, head).comment).toBe("Большая скидка");
  s = await act("purchase.edit", { ...head, comment: "  Скидка 30 %  " });
  expect(purchaseOf(s, head).comment).toBe("Скидка 30 %");
  expect(lastText(s)).toBe("Изменена закупка от 24.12.2026: комментарий Большая скидка → Скидка 30 %");
  s = await act("undo", { seq: s.events[0].seq });
  expect(purchaseOf(s, head).comment).toBe("Большая скидка");
  s = await act("purchase.edit", { ...head, comment: "   " });
  expect(purchaseOf(s, head).comment).toBe("");
  expect((await act("purchase.edit", { ...head, comment: "я".repeat(201) })).error).toBeTruthy();
});

test("экспорт и импорт: комментарий и обслуживание на месте, старый файл подходит", async () => {
  const source = (await (await app.request("/api/export", {}, env)).json()) as any,
    exported = (scope: "all" | "purchases"): any =>
      JSON.parse(JSON.stringify(exportDocument(source, { scope, period: "", timeZone: "Europe/Warsaw" })));
  const send = async (doc: object): Promise<any> => {
    const headers = { "content-type": "application/json", "x-user": user };
    return (await app.request("/api/import", { method: "POST", headers, body: JSON.stringify(doc) }, env)).json();
  };
  const wipe = () =>
    env.DB.batch(
      [...TABLE_NAMES]
        .reverse()
        .filter((t) => t !== "users")
        .map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
    );
  const all = exported("all"),
    [sheet] = toSheets(exported("purchases")),
    column = (title: string) => sheet.columns.findIndex((c) => c.title === title),
    service = sheet.rows.find((r) => r.includes("Заточка ножниц"))!;
  expect([service[column("Название")], service[column("Добавлено на склад")]]).toEqual(["Обслуживание", "нет"]);

  const money = (s: any) =>
    s.purchases
      .map((p: any) => [p.id, p.comment, p.items.map((i: any) => i.total)])
      .sort((a: string[], b: string[]) => a[0].localeCompare(b[0]));
  const before = money(await get());
  await wipe();
  await runSql("schema.sql");
  let s = await send(exported("purchases"));
  expect(money(s)).toEqual(before);
  expect(s.materials.filter((m: any) => m.service)).toHaveLength(1);
  expect(tools(s)).toEqual([]);

  // Файлы, сделанные раньше: полей ещё нет.
  for (const x of all.restore.purchases) delete x.comment;
  for (const x of all.restore.materials) delete x.service;
  s = await send(all);
  expect(s.error).toBeUndefined();
  expect(s.purchases.every((p: any) => p.comment === "")).toBe(true);
  expect(s.materials.every((m: any) => m.service === 0)).toBe(true);
});
