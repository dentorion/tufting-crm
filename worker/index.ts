import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { type Context, Hono } from "hono";
import { MAX_LENGTH, USER_ICONS } from "../shared/domain";
import { MAX_IMPORT_BYTES } from "../shared/exchange";
import { sameName } from "../shared/names";
import { actions } from "./actions";
import { AppError, must } from "./errors";
import { readExport } from "./export";
import { homeOnly } from "./guard";
import { addPurchases, checkImport, restore } from "./import";
import { bad, type Input, oneOf, timeZone, title } from "./input";
import { saveMockup } from "./mockup";
import { readEvents, readState } from "./state";
import { Tx } from "./tx";

export type Bindings = { DB: D1Database; FILES: R2Bucket };
type Env = { Bindings: Bindings };
const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Сколько раз пробуем записать, если нас опередил другой человек. */
const WRITE_ATTEMPTS = 5;

const app = new Hono<Env>();
app.use("/api/*", homeOnly);

/** Поля из запроса. Другой тип содержимого не берём: такой запрос чужая страница отправляет без спроса у браузера. */
async function fields(c: Context<Env>): Promise<Input> {
  if (!c.req.header("content-type")?.startsWith("application/json")) bad();
  const body = await c.req.json<unknown>();
  return body && typeof body === "object" && !Array.isArray(body) ? (body as Input) : bad();
}

app.get("/api/state", async (c) => c.json(await readState(c.env.DB)));

/** История дальше последних событий: ?before=<номер самого старого из показанных>. */
app.get("/api/events", async (c) => {
  const before = Number(c.req.query("before"));
  return Number.isInteger(before) ? c.json(await readEvents(c.env.DB, before)) : bad();
});

/** Все данные для экспорта: файл из них собирает экран. */
app.get("/api/export", async (c) => c.json(await readExport(c.env.DB)));

app.post("/api/users", async (c) => {
  const name = title((await fields(c)).name, MAX_LENGTH.userName);
  // «анна» и «Анна» один человек: второго не заводим, экран войдёт под первым.
  const { results } = await c.env.DB.prepare("SELECT name FROM users").all<{ name: string }>();
  if (!results.some((u) => sameName(u.name, name)))
    await c.env.DB.prepare("INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)")
      .bind(crypto.randomUUID(), name)
      .run();
  return c.json(await readState(c.env.DB));
});

/** Личная настройка того, кто прислал запрос. В историю не попадает. */
async function saveOwn(c: Context<Env>, column: "timezone" | "icon", value: string | null) {
  const { meta } = await c.env.DB.prepare(`UPDATE users SET ${column} = ? WHERE id = ?`)
    .bind(value, c.req.header("x-user") ?? "")
    .run();
  must(meta.changes, "no_user");
  return c.json(await readState(c.env.DB));
}

/** Пустое значение: как на устройстве. */
app.post("/api/timezone", async (c) => {
  const { timezone } = await fields(c);
  return saveOwn(c, "timezone", timezone ? timeZone(timezone) : null);
});

app.post("/api/icon", async (c) => saveOwn(c, "icon", oneOf((await fields(c)).icon, USER_ICONS)));

/** Кто прислал запрос. */
async function sender(c: Context<Env>): Promise<string> {
  const user = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?")
    .bind(c.req.header("x-user") ?? "")
    .first<{ id: string }>();
  must(user, "no_user");
  return user.id;
}

/** Выполняет изменение от имени пользователя и отдаёт свежие данные. Повтор того же запроса ничего не меняет. */
async function write(c: Context<Env>, work: (tx: Tx) => Promise<void>) {
  const user = await sender(c);
  const requestId = c.req.header("x-request") ?? null;
  // Если кто-то записал раньше нас, номер события занят: перечитываем данные и пробуем снова.
  for (let attempt = 1; ; attempt++) {
    try {
      const tx = await Tx.open(c.env.DB, user, requestId);
      if (!(await tx.isRepeat())) await work(tx);
      return c.json(await readState(c.env.DB));
    } catch (e) {
      const taken = e instanceof Error && /UNIQUE constraint failed: events\.seq/.test(e.message);
      if (!taken) throw e;
      must(attempt < WRITE_ATTEMPTS, "busy");
    }
  }
}

app.post("/api/act/:type", async (c) => {
  const type = c.req.param("type"),
    p = await fields(c);
  if (type === "undo") return write(c, (tx) => tx.revertLast(p.seq));
  must(Object.hasOwn(actions, type), "not_found");
  return write(c, async (tx) => tx.commit(type, await actions[type](tx, p)));
});

const importFields = (c: Context<Env>) => {
  must(Number(c.req.header("content-length") ?? 0) <= MAX_IMPORT_BYTES, "import_too_big");
  return fields(c);
};
/** Что будет, если загрузить этот файл. Ничего не записывает. */
app.post("/api/import/check", async (c) => c.json(await checkImport(c.env.DB, c.env.FILES, await importFields(c))));

app.post("/api/import", async (c) => {
  const doc = await importFields(c);
  // Сначала полная проверка: она же отказывает чужим и неполным файлам.
  const check = await checkImport(c.env.DB, c.env.FILES, doc);
  if (check.scope === "purchases")
    return write(c, async (tx) => {
      const count = await addPurchases(tx, doc);
      if (count) await tx.commit("import.purchases", { count });
    });
  await restore(c.env.DB, c.env.FILES, doc, await sender(c));
  return c.json(await readState(c.env.DB));
});

app.post("/api/canvases/:id/mockup", async (c) => {
  must(Number(c.req.header("content-length") ?? 0) <= MAX_FILE_BYTES, "file_too_big");
  const body = await c.req.arrayBuffer();
  must(body.byteLength <= MAX_FILE_BYTES, "file_too_big");
  return write(c, async (tx) => {
    const { data } = await saveMockup(tx, c.env.FILES, c.req.param("id"), body);
    await tx.commit("canvas.mockup", data);
  });
});

app.get("/api/files/:key{[0-9a-f-]+\\.(jpg|png)}", async (c) => {
  const key = c.req.param("key"),
    file = await c.env.FILES.get(key);
  if (!file) return c.notFound();
  return new Response(await file.arrayBuffer(), {
    headers: {
      "content-type": key.endsWith("png") ? "image/png" : "image/jpeg",
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
});

app.onError((e, c) => {
  if (e instanceof AppError) return c.json({ error: e.code, subject: e.subject }, 400);
  if (e instanceof SyntaxError) return c.json({ error: "bad_input" }, 400);
  console.error(e);
  return c.json({ error: "server" }, 500);
});

export default app;
