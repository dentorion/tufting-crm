import { expect, test } from "vitest";
import { act, d, env, get, stretched } from "./testing";

const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const without = ({ events: _, events_total: __, ...s }: any) => s;
const named = (s: any, name: string) => s.rugs.find((r: any) => r.name === name);

test("готовый ковёр списывают для дома и возвращают", async () => {
  let s = await act("rug.enter", {
    step: "listed",
    name: "Ёж",
    has_backing: true,
    places: [{ platform_id: "olx", price: 100 }],
  });
  const rug_id = named(s, "Ёж").id;
  const home = (body = {}) => act("rug.home", { rug_id, date: d, ...body });
  // Сначала снимают с продажи.
  expect((await home()).error).toBe("wrong_stage");
  expect((await act("home.return", { rug_id })).error).toBe("wrong_stage");
  await act("rug.unlist", { rug_id });
  await act("ad.add", { rug_id, platform_id: "olx", type: "paid", status: "finished", date: d, cost: 500 });
  const ready = await get();
  expect((await home({ date: "" })).error).toBe("bad_input");

  s = await home({ comment: "в спальню" });
  expect(named(s, "Ёж")).toMatchObject({ stage: "scrapped", home_on: d, home_comment: "в спальню" });
  expect(s.home_uses).toMatchObject([{ rug_id, user: expect.any(String) }]);
  expect(s.ads).toEqual(ready.ads);
  for (const type of ["rug.home", "rug.sell", "rug.gift", "rug.list"])
    expect((await act(type, { rug_id, date: d, price: 100, places: [] })).error).toBe("wrong_stage");
  expect(without(await undo())).toEqual(without(ready));

  await home();
  expect(without(await act("home.return", { rug_id }))).toEqual(without(ready));
  // Забрали второй раз: в журнале одна строка.
  s = await home();
  expect(s.home_uses).toHaveLength(1);
});

test("неготовый и проданный ковёр домой не забрать, у готового спрашиваем про ткань", async () => {
  const sold = named(await act("rug.enter", { step: "sold", name: "Сыч", price: 100, date: d }), "Сыч");
  expect((await act("rug.home", { rug_id: sold.id, date: d })).error).toBe("wrong_stage");
  const canvas_id = await stretched();
  const rug_id = named(await act("rug.add", { canvas_id, name: "Кит", width_cm: 5, length_cm: 5 }), "Кит").id;
  expect((await act("rug.home", { rug_id, date: d })).error).toBe("wrong_stage");
  await act("canvas.unframe", { canvas_id, no_weight: true });
  await act("rug.finish", { rug_id, has_backing: false });
  expect((await act("rug.home", { rug_id, date: d })).error).toBe("choose_backing");
  const s = await act("rug.home", { rug_id, date: d, has_backing: true, scrap: true });
  expect(named(s, "Кит")).toMatchObject({ stage: "scrapped", home_on: d, has_backing: 1 });
});

test("«Экспорт» и «Импорт» сохраняют домашние ковры, прежние файлы без них загружаются", async () => {
  const { readTables } = await import("./export");
  const { restore } = await import("./import");
  const tables: any = await readTables(env.DB),
    kept = await get();
  expect(kept.home_uses).toHaveLength(2);
  const load = (restoreTables: object) =>
    restore(
      env.DB,
      env.FILES,
      {
        ...{ format: "tufting-crm-export", formatVersion: 1, scope: "all", exportedAt: new Date().toISOString() },
        restore: restoreTables,
      },
      "test",
    );
  await load(tables);
  const after = await get();
  expect(after.rugs).toEqual(kept.rugs);
  expect(after.home_uses).toEqual(kept.home_uses);

  await load({ ...tables, rugs: tables.rugs.map(({ home_on: _, home_comment: __, ...r }: any) => r) });
  const old = await get();
  expect(old.rugs[0]).toMatchObject({ home_on: null, home_comment: "" });
  expect(old.home_uses).toEqual([]);
});
