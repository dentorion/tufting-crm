import { expect, test } from "vitest";
import { act, buy, d, env, get, stretched, YARN } from "./testing";

const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const without = ({ events: _, events_total: __, ...s }: any) => s;
const named = (s: any, name: string) => s.rugs.filter((r: any) => r.name === name);

test("ковёр вносят сразу на склад: на любом этапе после рамы", async () => {
  await buy({ ...YARN, qty: 1, total: 1000 });
  const before = await get();
  // Ни размера, ни площадки, ни цены.
  let s = await act("rug.enter", { step: "listed", name: "Маус", has_backing: true, places: [{ platform_id: null }] });
  expect(named(s, "Маус")[0]).toMatchObject({ canvas_id: null, width_cm: null, stage: "ready", listed: 1, cost: 0 });
  expect(s.listings).toEqual([]);
  expect(without(await undo())).toEqual(without(before));

  s = await act("rug.enter", { step: "sold", name: "Лого", price: 6500, date: d });
  // Такое же название у другого ковра допустимо, даты подарка может не быть.
  s = await act("rug.enter", { step: "gifted", name: "Лого", width_cm: 40, length_cm: 30, comment: "другу" });
  expect(named(s, "Лого")).toMatchObject([
    { stage: "sold", sold_price: 6500, sold_on: d },
    { stage: "gifted", gifted_on: null, gift_comment: "другу", sold_price: null, width_cm: 40 },
  ]);
  expect(s.canvases).toEqual(before.canvases);
  expect(s.skeins).toEqual(before.skeins);
  expect((await act("rug.enter", { step: "shearing", name: "Х" })).error).toBe("bad_input");
  expect((await act("rug.enter", { step: "gifted", name: "Х", width_cm: 40 })).error).toBe("half_size");
  expect((await act("rug.enter", { step: "sold", name: "Х", date: d })).error).toBe("bad_input");
});

test("внесённый ковёр меняют, возвращают, дарят и удаляют", async () => {
  let s = await act("rug.enter", { step: "sold", name: "Танк", price: 45_000, date: d });
  const rug_id = named(s, "Танк")[0].id;
  s = await act("rug.edit", { rug_id, name: "Танк", width_cm: 80, length_cm: 60 });
  expect(named(s, "Танк")[0].width_cm).toBe(80);
  await act("rug.edit", { rug_id, name: "Танк" });

  await act("rug.return", { rug_id, date: d });
  // Внесли проданным и вернули: о ткани ещё не спрашивали, спросим, когда он снова уйдёт.
  expect((await act("rug.gift", { rug_id, date: d })).error).toBe("choose_backing");
  s = await act("rug.back", { rug_id, before: true });
  expect(named(s, "Танк")[0]).toMatchObject({ has_backing: 1, backed_at: null });
  s = await act("rug.list", { rug_id, places: [{ platform_id: "olx" }] });
  expect(s.listings.filter((x: any) => x.rug_id === rug_id)).toMatchObject([{ platform_id: "olx", price: null }]);
  s = await act("rug.gift", { rug_id, date: d });
  expect(named(s, "Танк")[0]).toMatchObject({ stage: "gifted", listed: 0, gifted_on: d });
  s = await act("gift.edit", { rug_id, comment: "сестре" });
  expect(named(s, "Танк")[0]).toMatchObject({ gifted_on: null, gift_comment: "сестре" });

  const full = await get();
  s = await act("rug.remove", { rug_id });
  expect(named(s, "Танк")).toEqual([]);
  expect(s.sales.some((x: any) => x.rug_id === rug_id)).toBe(false);
  expect(without(await undo())).toEqual(without(full));
});

test("внесённый ковёр ждёт стрижку и идёт обычным путём, прежняя ткань со склада не уходит", async () => {
  let s = await buy({ kind: "backing", name: "Фетр", qty: 20_000, total: 2000 });
  const backing_id = s.materials.find((m: any) => m.kind === "backing").id,
    size = { width_cm: 40, length_cm: 30 };
  const left = (state: any) => state.materials.find((m: any) => m.id === backing_id).qty;
  s = await act("rug.enter", { step: "wait_shear", name: "Ель", ...size });
  const rug_id = named(s, "Ель")[0].id;
  expect(named(s, "Ель")[0]).toMatchObject({ stage: "wait_shear", has_backing: 0, finished_at: null, width_cm: 40 });
  expect((await act("rug.finish", { rug_id })).error).toBe("choose_backing");
  s = await act("rug.finish", { rug_id, has_backing: true, backing_id, backing_w: 44, backing_l: 34 });
  expect(left(s)).toBe(20_000 - 44 * 34);
  // Ткань уже ушла со склада: удаление потеряло бы этот расход.
  expect((await act("rug.remove", { rug_id })).error).toBe("rug_used");

  expect((await act("rug.enter", { step: "ready", name: "Пихта", ...size })).error).toBe("choose_backing");
  const before = left(s);
  s = await act("rug.enter", { step: "ready", name: "Пихта", has_backing: true, ...size });
  expect(named(s, "Пихта")[0]).toMatchObject({ stage: "ready", listed: 0, has_backing: 1, backed_at: null });
  s = await act("rug.enter", { step: "wait_shear", name: "Туя", ...size });
  s = await act("rug.finish", { rug_id: named(s, "Туя")[0].id, has_backing: true, before: true });
  expect(named(s, "Туя")[0]).toMatchObject({ stage: "ready", has_backing: 1 });
  expect(left(s)).toBe(before);
  // Ткань приклеили ещё до стрижки: не спрашиваем и не списываем, даже если ответ прислали.
  s = await act("rug.enter", { step: "wait_shear", name: "Кедр", has_backing: true, ...size });
  expect(named(s, "Кедр")[0]).toMatchObject({ stage: "wait_shear", has_backing: 1, backed_at: null });
  s = await act("rug.finish", { rug_id: named(s, "Кедр")[0].id });
  expect(named(s, "Кедр")[0]).toMatchObject({ stage: "ready", has_backing: 1, backed_at: null });
  expect(s.events[0].data.has_backing).toBe(true);
  expect(left(s)).toBe(before);
  s = await act("rug.enter", { step: "wait_shear", name: "Тис", ...size });
  s = await act("rug.spoil", { rug_id: named(s, "Тис")[0].id });
  expect(named(s, "Тис")[0]).toMatchObject({ stage: "scrapped", home_on: null });
});

test("обычный ковёр дарят с ответом про ткань", async () => {
  const canvas_id = await stretched();
  const s = await act("rug.add", { canvas_id, name: "Кит", width_cm: 5, length_cm: 5 });
  const rug_id = named(s, "Кит")[0].id;
  expect((await act("rug.gift", { rug_id })).error).toBe("wrong_stage");
  await act("canvas.unframe", { canvas_id, no_weight: true });
  await act("rug.finish", { rug_id, has_backing: false });
  expect((await act("rug.gift", { rug_id })).error).toBe("choose_backing");
  expect((await act("rug.gift", { rug_id, has_backing: true, before: true })).error).toBe("bad_input");
  const gifted = await act("rug.gift", { rug_id, has_backing: true, scrap: true });
  expect(named(gifted, "Кит")[0]).toMatchObject({ stage: "gifted", has_backing: 1 });
});

test("файл, выгруженный до «Подаренных», загружается", async () => {
  const { readTables } = await import("./export");
  const { restore } = await import("./import");
  const tables: any = await readTables(env.DB);
  const kept = await get();
  const doc = (restoreTables: object) => ({
    ...{ format: "tufting-crm-export", formatVersion: 1, scope: "all", exportedAt: new Date().toISOString() },
    restore: restoreTables,
  });
  // Круг: внесённые, проданные и подаренные ковры возвращаются как были.
  await restore(env.DB, env.FILES, doc(tables), "test");
  const after = await get();
  for (const part of ["rugs", "sales", "listings", "statuses"]) expect(after[part]).toEqual(kept[part]);
  const old = {
    ...tables,
    statuses: tables.statuses.filter((x: any) => x.id !== "gifted"),
    ...{ rugs: [], sales: [], listings: [], yarn_usage: [], ads: [], moves: [] },
    events: [],
  };
  await restore(env.DB, env.FILES, doc(old), "test");
  expect((await get()).statuses.find((x: any) => x.id === "gifted")).toMatchObject({ name: "Подаренные", system: 1 });
});
