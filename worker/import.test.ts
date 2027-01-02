import { expect, test } from "vitest";
import { exportDocument } from "../src/lib/export/document";
import { TABLE_NAMES } from "../shared/exchange";
import { fill } from "../visual/data";
import { act, app, buy, d, env, get, reweigh, runSql, user, YARN } from "./testing";

const exported = async (scope: "all" | "purchases" | "stock" = "all"): Promise<any> => {
  const source = (await (await app.request("/api/export", {}, env)).json()) as any;
  return JSON.parse(JSON.stringify(exportDocument(source, { scope, period: "", timeZone: "Europe/Warsaw" })));
};
const send = async (path: string, doc: object, who = user): Promise<any> => {
  const headers = { "content-type": "application/json", "x-user": who };
  return (await app.request(`/api/${path}`, { method: "POST", headers, body: JSON.stringify(doc) }, env)).json();
};
/** Без времени выгрузки и записи о самом импорте. */
const content = ({ exportedAt, history, restore, ...rest }: any) => ({
  ...rest,
  history: history.filter((e: any) => e.action !== "import.all"),
  restore: { ...restore, events: restore.events.filter((e: any) => e.type !== "import.all") },
});
const wipe = () => env.DB.batch([...TABLE_NAMES].reverse().map((t) => env.DB.prepare(`DELETE FROM ${t}`)));
let saved: any;
/** Базу наполняют десятки действий подряд: на занятом компьютере это дольше обычных 30 секунд. */
const FILL_TIMEOUT_MS = 90_000;

test(
  "«Всё» восстанавливает базу один в один, и последнее действие можно отменить",
  { timeout: FILL_TIMEOUT_MS },
  async () => {
    await runSql("yarn.sql");
    await fill();
    let s = await get();
    await reweigh(s.skeins.find((k: any) => k.state === "shelf").id, 40);
    const sold = s.rugs.find((r: any) => r.stage === "sold");
    await act("rug.return", { rug_id: sold.id, date: d, comment: "=1+1 '; DROP TABLE rugs" });
    const { id } = s.materials.find((m: any) => m.kind === "backing");
    await act("stock.writeoff", { kind: "backing", material_id: id, qty: 5000, reason: "scraps", date: d });
    // Площадь ковра, закреплённая стоимость и остаток, найденный при пересчёте.
    const canvas = (await get()).canvases.find((c: any) => c.stage === "tufting"),
      areas = [{ name: "По макету", width_cm: 10, length_cm: 10, area_cm2: 70 }];
    expect((await act("canvas.areas", { canvas_id: canvas.id, rugs: areas })).error).toBeUndefined();
    await env.DB.prepare("UPDATE canvases SET glue_cost = 900, spray_cost = 1100 WHERE id = ?").bind(canvas.id).run();
    const { qty } = (await get()).materials.find((m: any) => m.id === id);
    await act("stock.recount", { material_id: id, was: qty, now: qty + 5000 });
    saved = await exported();
    expect(saved.rugs.find((r: any) => r.areaCm2 === 70)).toBeDefined();
    expect(saved.restore.events.at(-1).data).toContain('"cost":');
    expect(saved.restore.moves.length).toBeGreaterThan(5);
    expect(saved.rugNorms).toContainEqual({
      kind: "backing",
      kindName: "Антискользящая ткань",
      quantity: 0.64,
      unit: "m2",
    });

    await buy({ ...YARN, qty: 2, total: 100 });
    const check = await send("import/check", saved);
    expect(check).toMatchObject({ scope: "all", lost: { mockups: 0, photos: 0 } });
    expect(check.now.purchases).toBe(check.file.purchases + 1);
    s = await send("import", saved);
    expect(s.error).toBeUndefined();
    expect(content(await exported())).toEqual(content(saved));
    expect(s.events[0]).toMatchObject({ type: "import.all", can_undo: 0 });

    const last = s.events.find((e: any) => e.can_undo && !e.undone);
    s = await act("undo", { seq: last.seq });
    expect(s.materials.find((m: any) => m.id === id).qty).toBe(
      saved.stock.find((x: any) => x.materialId === id).quantity * 10_000 - 5000,
    );
  },
);

test("в пустую базу: человек с тем же именем не раздваивается, остальные остаются", async () => {
  await wipe();
  await env.DB.prepare("INSERT INTO users (id, name) VALUES ('new', 'тест'), ('guest', 'Гость')").run();
  const s = await send("import", saved, "new");
  expect(s.users.map((u: any) => u.id).sort()).toEqual(["guest", "new"]);
  const now = content(await exported()),
    was = content(saved);
  for (const t of TABLE_NAMES.filter((t) => t !== "users" && t !== "events"))
    expect(now.restore[t], t).toEqual(was.restore[t]);
  for (const part of ["stock", "rugs", "sales", "purchases", "canvases"])
    expect(JSON.stringify(now[part]).toLowerCase(), part).toEqual(JSON.stringify(was[part]).toLowerCase());
});

test("в файле ещё нет расхода на ковёр и площади: загружается, они не заданы", async () => {
  const doc = structuredClone(saved);
  delete doc.restore.rug_norms;
  delete doc.restore.ads;
  delete doc.restore.production_plans;
  for (const rug of doc.restore.rugs) delete rug.area_cm2;
  for (const canvas of doc.restore.canvases) delete canvas.spray_cost;
  const s = await send("import", doc, "new");
  expect(s.error).toBeUndefined();
  expect(s.rug_norms).toEqual([]);
  expect(s.ads).toEqual([]);
  expect(s.production_plans).toEqual([]);
  expect(s.rugs.every((r: any) => r.area_cm2 === null)).toBe(true);
});

test("испорченный файл ничего не меняет и называет место", async () => {
  const before = await exported(),
    broken = (change: (doc: any) => void) => {
      const doc = structuredClone(saved);
      change(doc);
      return send("import", doc, "new");
    };
  const T = (doc: any) => doc.restore;
  for (const [change, error, subject] of [
    [(x) => (x.format = "другое"), "import_foreign"],
    [(x) => (x.formatVersion = 2), "import_newer"],
    [(x) => (x.scope = "stock"), "import_partial"],
    [(x) => delete x.restore, "import_old"],
    [
      (x) => (T(x).purchase_items[2].purchase_id = "нет"),
      "import_broken",
      "«Товары закупок», запись 3, поле purchase_id",
    ],
    [(x) => (T(x).skeins[0].weight_g = "много"), "import_broken", "«Мотки», запись 1, поле weight_g"],
    [(x) => (T(x).rugs[1].id = T(x).rugs[0].id), "import_broken", "«Ковры», поле id"],
    [(x) => (T(x).rugs = T(x).rugs.map((r: any) => ({ ...r, "id) --": 1 }))), "import_broken"],
    [(x) => (T(x).events.at(-1).undo = `[{"t":"rugs; DROP TABLE rugs","id":"1","before":null}]`), "import_broken"],
    [(x) => (T(x).purchase_items[0].yarn_id = T(x).purchase_items[0].material_id = null), "import_broken"],
    // Этап не проверить заранее: отказывает сама база уже посреди записи.
    [(x) => (T(x).rugs.at(-1).stage = "выдуман"), "import_broken"],
  ] as [(doc: any) => void, string, string?][])
    expect(await broken(change)).toMatchObject({ error, ...(subject && { subject }) });
  expect(content(await exported())).toEqual(content(before));
});

test("«Закупки» добавляют недостающее без склада, повтор не добавляет ничего", async () => {
  const doc = await exported("purchases"),
    total = doc.purchases.length;
  expect(await send("import/check", doc)).toMatchObject({ added: 0, known: total });
  await wipe();
  await env.DB.prepare("INSERT INTO users (id, name) VALUES ('new', 'Тест')").run();
  // Такой цвет уже есть под другим номером: второй не заводим.
  const [y] = doc.yarns;
  await env.DB.prepare(
    "INSERT INTO yarns (id,brand,model,color,hex,skein_g,skein_m) VALUES ('mine',?,?,?,'#000000',100,1)",
  )
    .bind(y.brand.toUpperCase(), y.model, y.color)
    .run();
  expect(await send("import/check", doc)).toMatchObject({ added: total, known: 0, offStock: total });
  let s = await send("import", doc, "new");
  expect(s.purchases).toHaveLength(total);
  expect(s.skeins).toHaveLength(0);
  expect(s.yarns.filter((x: any) => x.color === y.color && x.model === y.model)).toHaveLength(1);
  expect(new Set(s.brands.map((b: any) => b.name)).size).toBe(s.brands.length);
  const again = await exported("purchases"),
    amounts = (x: any) =>
      x.purchases
        .flatMap((p: any) => p.items.map((i: any) => [i.id, p.date, i.quantity, i.unit, i.total, i.packGrams]))
        .sort();
  expect(amounts(again)).toEqual(amounts(doc));
  s = await send("import", doc, "new");
  expect([s.purchases.length, s.events.length]).toEqual([total, 1]);
  s = await send("act/undo", { seq: 1 }, "new");
  expect(s.purchases).toHaveLength(0);

  doc.purchases[0].items[0].yarnId = "нет";
  expect((await send("import", doc, "new")).error).toBe("import_broken");
});

test("имя сменили после выгрузки: человек узнаётся по номеру, а в другой базе по иконке", async () => {
  for (const id of [user, "другой"]) {
    await wipe();
    await env.DB.prepare("INSERT INTO users (id, name, icon) VALUES (?, 'Новое имя', 'man'), ('now', 'Я', 'woman')")
      .bind(id)
      .run();
    const s = await send("import", saved, "now");
    expect(s.users.map((u: any) => u.id).sort()).toEqual([id, "now"].sort());
    expect(new Set(s.events.slice(1).map((e: any) => e.user))).toEqual(new Set(["Новое имя"]));
  }
});
