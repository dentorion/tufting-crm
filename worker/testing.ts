// Общая часть серверных тестов: чистая база в памяти и короткие вызовы. Рабочую базу тесты не трогают.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll } from "vitest";
import { getPlatformProxy } from "wrangler";
import app from "./index";

export { app };
export let env: any;
export let user = "";
let dispose: () => Promise<void>;

beforeAll(async () => {
  const proxy = await getPlatformProxy({ persist: false });
  ({ env, dispose } = proxy);
  const sql = readFileSync("schema.sql", "utf8").replace(/^--.*$/gm, "");
  const statements = sql.split(";").filter((s) => s.trim());
  await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
  const res = await app.request(
    "/api/users",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Тест" }) },
    env,
  );
  user = ((await res.json()) as any).users[0].id;
});
afterAll(() => dispose());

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
