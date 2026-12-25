import { expect, test } from "vitest";
import { app, env, get, user } from "./testing";

type Options = { method?: string; headers?: Record<string, string>; body?: string };
async function send(path: string, { headers, ...options }: Options = {}) {
  const res = await app.request(path, { ...options, headers: { "content-type": "application/json", ...headers } }, env);
  return { status: res.status, error: ((await res.json()) as any).error };
}
const post = (path: string, headers: Record<string, string>, body = "{}") =>
  send(path, { method: "POST", headers: { "x-user": user, ...headers }, body });

test("отвечаем только по домашнему адресу", async () => {
  for (const host of [
    "localhost:8787",
    "127.0.0.1:8787",
    "[::1]:8787",
    "192.168.0.5:8787",
    "10.0.0.5",
    "172.20.0.2:80",
  ])
    expect(await send("/api/state", { headers: { host } })).toMatchObject({ status: 200 });
  for (const host of [
    "evil.example:8787",
    "192.168.0.5.evil.example",
    "localhost.evil.example",
    "8.8.8.8",
    "172.32.0.1",
  ]) {
    expect((await send("/api/state", { headers: { host } })).error).toBe("foreign_site");
    expect((await send("/api/files/ab.jpg", { headers: { host } })).error).toBe("foreign_site");
  }
});

test("изменения принимаем только со своей страницы", async () => {
  const host = "192.168.0.5:8787",
    names = async () => (await get()).users.length,
    before = await names();
  for (const origin of ["http://evil.example", "null", "http://192.168.0.5:9999"])
    for (const path of ["/api/users", "/api/timezone", "/api/icon", "/api/act/platform.add", "/api/canvases/x/mockup"])
      expect((await post(path, { host, origin }, '{"name":"Чужой"}')).error).toBe("foreign_site");
  // Простой запрос без проверки браузером: тип не JSON.
  expect((await post("/api/users", { host, "content-type": "text/plain" }, '{"name":"Чужой"}')).error).toBe(
    "bad_input",
  );
  expect(await names()).toBe(before);
  const own = await post("/api/act/platform.add", { host, origin: `http://${host}` }, '{"name":"Своя"}');
  expect(own).toEqual({ status: 200, error: undefined });
});

test("пустой и испорченный запрос отклоняются понятно", async () => {
  for (const path of ["/api/users", "/api/timezone", "/api/icon", "/api/act/undo", "/api/act/platform.add"])
    for (const body of ["null", "", "{", "5", "[]", '"x"'])
      expect(await post(path, {}, body)).toEqual({ status: 400, error: "bad_input" });
});

test("слишком много записей сразу: понятный отказ вместо ошибки сервера", async () => {
  const answers = await Promise.all(
    Array.from({ length: 12 }, (_, i) => post("/api/act/platform.add", {}, JSON.stringify({ name: `Сразу ${i}` }))),
  );
  const refused = answers.filter((a) => a.error);
  expect(refused.every((a) => a.error === "busy")).toBe(true);
  const saved = (await get()).platforms.filter((p: any) => p.name.startsWith("Сразу"));
  expect(saved).toHaveLength(answers.length - refused.length);
});
