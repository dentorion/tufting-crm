// Общая часть серверных тестов: чистая база в памяти и короткие вызовы. Рабочую базу тесты не трогают.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll } from "vitest";
import { getPlatformProxy } from "wrangler";
import { averagePrice } from "../shared/prices";
import app from "./index";

export { app };
export let env: any;
export let user = "";
let dispose: () => Promise<void>;

beforeAll(async () => {
  const proxy = await getPlatformProxy({ persist: false });
  ({ env, dispose } = proxy);
  await runSql("schema.sql");
  user = "test";
  await env.DB.batch(
    ["DELETE FROM users", "INSERT INTO users (id, name, icon) VALUES ('test', 'Тест', 'man')"].map((x) =>
      env.DB.prepare(x),
    ),
  );
});
afterAll(() => dispose());

/** Выполняет файл с командами базы. */
export async function runSql(file: string) {
  const sql = readFileSync(file, "utf8").replace(/^--.*$/gm, "");
  const statements = sql.split(";").filter((s) => s.trim());
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
}

/** Любая дата, если для теста она не важна. */
export const d = "2026-12-24";

/** Отправляет действие, как это делает экран. Ответ: новое состояние или { error }. request: номер запроса, у повтора он прежний. */
export async function act(type: string, body: object, request: string = crypto.randomUUID()): Promise<any> {
  const headers = { "content-type": "application/json", "x-user": user, "x-request": request },
    init = { method: "POST", headers, body: JSON.stringify(body) };
  return (await app.request(`/api/act/${type}`, init, env)).json();
}
export const get = async (): Promise<any> => (await app.request("/api/state", {}, env)).json();

/** Закупка из одного товара. */
export const buy = (item: object) => act("item.add", { purchase_id: crypto.randomUUID(), date: d, ...item });
export const YARN = {
  kind: "yarn",
  brand: "Фирма",
  model: "Bulky",
  color: "Белый",
  hex: "#ffffff",
  skein_g: 100,
  skein_m: 100,
};

/** Новое полотно на новой раме, готовое для ковров. Возвращает его id. */
export async function stretched(): Promise<string> {
  let s = await buy({ kind: "canvas", name: "Для работы", qty: 100, total: 0 });
  const material_id = s.materials.find((m: any) => m.name === "Для работы").id;
  s = await act("frame.add", { name: "Рабочая", width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 });
  const frame_id = s.frames.find((f: any) => f.name === "Рабочая").id;
  s = await act("canvas.stretch", { frame_id, number: 1, date: d, material_id });
  return s.canvases[0].id;
}

/** Пересчёт мотков или банок: что сейчас на складе, кроме исправленного в now. weights: новый вес начатых. */
export async function recount(
  link: { yarn_id: string } | { material_id: string },
  now: object = {},
  weights: Record<string, number> = {},
) {
  const s = await get();
  const isYarn = "yarn_id" in link;
  const units = isYarn
    ? s.skeins
        .filter((k: any) => k.yarn_id === link.yarn_id && k.state === "shelf")
        .map((k: any) => ({ ...k, left_g: k.weight_g, tare_g: null }))
    : s.glue_cans.filter((c: any) => c.material_id === link.material_id);
  const isWhole = (u: any) => u.left_g === u.full_g && u.tare_g === null,
    whole = units.filter(isWhole);
  const body = {
    ...link,
    whole: [...new Set(whole.map((u: any) => u.full_g))].map((full_g) => {
      const n = whole.filter((u: any) => u.full_g === full_g).length;
      return { full_g, was: n, now: n };
    }),
    open: units
      .filter((u: any) => !isWhole(u))
      .map((u: any) => ({ id: u.id, was: u.left_g, now: weights[u.id] ?? u.left_g + (u.tare_g ?? 0) })),
    added: [],
    ...now,
  };
  return act("stock.recount", body);
}

/** Новый вес одного мотка. Целый моток при этом становится начатым. */
export async function reweigh(skein_id: string, weight_g: number) {
  const k = (await get()).skeins.find((x: any) => x.id === skein_id);
  const { yarn_id, full_g } = k;
  if (k.weight_g < full_g) return recount({ yarn_id }, {}, { [skein_id]: weight_g });
  return recount({ yarn_id }, { whole: [{ full_g, was: 1, now: 0 }], added: weight_g ? [weight_g] : [] });
}

/** Средняя цена 100 г пряжи в целых грошах, как её видно на экране. */
export function yarnPrice(s: any): number | null {
  const price = averagePrice(s, "yarn");
  return price === null ? null : Math.round(price);
}
