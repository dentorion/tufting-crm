import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { type Context, Hono } from "hono";
import { isOnFrame, MAX_LENGTH, USER_ICONS } from "../shared/domain";
import { actions } from "./actions";
import { AppError, must } from "./errors";
import { homeOnly } from "./guard";
import { bad, type Input, oneOf, text, timeZone } from "./input";
import { readState } from "./state";
import { Tx } from "./tx";

type Env = { Bindings: { DB: D1Database; FILES: R2Bucket } };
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

app.post("/api/users", async (c) => {
  const { name } = await fields(c);
  await c.env.DB.prepare("INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)")
    .bind(crypto.randomUUID(), text(name, MAX_LENGTH.userName))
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

/** Выполняет изменение от имени пользователя и отдаёт свежие данные. Повтор того же запроса ничего не меняет. */
async function write(c: Context<Env>, work: (tx: Tx) => Promise<void>) {
  const user = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?")
    .bind(c.req.header("x-user") ?? "")
    .first<{ id: string }>();
  must(user, "no_user");
  const requestId = c.req.header("x-request") ?? null;
  // Если кто-то записал раньше нас, номер события занят: перечитываем данные и пробуем снова.
  for (let attempt = 1; ; attempt++) {
    try {
      const tx = await Tx.open(c.env.DB, user.id, requestId);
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

/** Тип картинки по первым байтам: имени файла и заголовкам не верим. */
function imageType(body: ArrayBuffer): "jpg" | "png" | null {
  const head = new Uint8Array(body.slice(0, 4)),
    startsWith = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (startsWith(0xff, 0xd8, 0xff)) return "jpg";
  return startsWith(0x89, 0x50, 0x4e, 0x47) ? "png" : null;
}

/** Макет полотна. Старый файл не удаляем, чтобы работала отмена. */
app.post("/api/canvases/:id/mockup", async (c) => {
  must(Number(c.req.header("content-length") ?? 0) <= MAX_FILE_BYTES, "file_too_big");
  const body = await c.req.arrayBuffer();
  must(body.byteLength <= MAX_FILE_BYTES, "file_too_big");
  const ext = imageType(body);
  must(ext, "bad_image");
  const key = `${crypto.randomUUID()}.${ext}`;
  return write(c, async (tx) => {
    const canvas = await tx.get("canvases", c.req.param("id"));
    must(isOnFrame(canvas), "wrong_stage");
    await c.env.FILES.put(key, body);
    tx.update("canvases", canvas, { mockup: key });
    await tx.commit("canvas.mockup", { number: canvas.number });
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
  if (e instanceof AppError) return c.json({ error: e.code }, 400);
  if (e instanceof SyntaxError) return c.json({ error: "bad_input" }, 400);
  console.error(e);
  return c.json({ error: "server" }, 500);
});

export default app;
