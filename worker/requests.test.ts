import { expect, test } from "vitest";
import { act, buy, d, get, stretched, YARN } from "./testing";

test("повтор запроса без ответа не записывается второй раз, новый такой же запрос записывается", async () => {
  let s = await buy({ kind: "stick", name: "Палочки", qty: 10, total: 100 });
  const material_id = s.materials.find((m: any) => m.name === "Палочки").id,
    body = { material_id, qty: 3, date: d, reason: "lost" },
    left = async () => (await get()).materials.find((m: any) => m.id === material_id).qty;

  const request = crypto.randomUUID();
  await act("stock.writeoff", body, request);
  s = await act("stock.writeoff", body, request);
  expect(s.error).toBeUndefined();
  expect(await left()).toBe(7);

  // Телефон повторил запрос, пока первый ещё выполнялся.
  const together = crypto.randomUUID();
  await Promise.all([1, 2, 3].map(() => act("stock.writeoff", body, together)));
  expect(await left()).toBe(4);

  await act("stock.writeoff", body);
  expect(await left()).toBe(1);
  // Отклонённый запрос номер не занимает: его можно исправить и отправить снова.
  const rejected = crypto.randomUUID();
  expect((await act("stock.writeoff", body, rejected)).error).toBe("not_enough");
  await act("stock.writeoff", { ...body, qty: 1 }, rejected);
  expect(await left()).toBe(0);
});

test("два человека одновременно берут последнюю банку: списывается один раз", async () => {
  const s = await buy({ kind: "spray", name: "Последняя", qty: 100, total: 100 });
  const material_id = s.materials.find((m: any) => m.name === "Последняя").id;
  const answers = await Promise.all([1, 2].map(() => act("spray.empty", { material_id })));
  expect(answers.map((a) => a.error).sort()).toEqual(["not_enough", undefined]);
});

test("испорченный список отклоняется понятно и ничего не меняет", async () => {
  const canvas_id = await stretched();
  await buy({ ...YARN, qty: 1, total: 100 });
  let s = await act("rug.add", { canvas_id, name: "Список", width_cm: 1, length_cm: 1 });
  const rug_id = s.rugs[0].id;
  s = await act("skein.take", { rug_id, skein_ids: [s.skeins[0].id] });
  for (const broken of [[null], [1], ["x"], {}, null]) {
    expect((await act("skein.back", { rug_id, skeins: broken })).error).toBe("bad_input");
    expect((await act("skein.return", { rug_id, yarns: broken })).error).toBe("bad_input");
  }
  expect((await get()).skeins).toEqual(s.skeins);
  await act("skein.back", { rug_id, skeins: [{ skein_id: s.skeins[0].id, weight_g: 0 }] });
  await act("rug.tufted", { rug_id });
  expect((await act("canvas.glue", { canvas_id, cans: [null] })).error).toBe("bad_input");
});
