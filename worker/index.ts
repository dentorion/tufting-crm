import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { type Context, Hono } from "hono";
import { isOnFrame } from "../shared/domain";
import type { Refusal } from "../shared/errors";
import { MAX_IMPORT_BYTES } from "../shared/exchange";
import { isAction } from "../shared/events";
import { actions } from "./actions";
import { AppError, must } from "./errors";
import { readExport } from "./export";
import { homeOnly } from "./guard";
import { addPurchases, checkImport, restore } from "./import";
import { bad, type Input, int, moment, timeZone } from "./input";
import { readImages, storeImage } from "./images";
import { readEvents, readState } from "./state";
import { Tx } from "./tx";
import { changeMockup } from "./workshop";

type Bindings = { DB: D1Database; FILES: R2Bucket };
type Env = { Bindings: Bindings };
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const YEAR_S = 365 * 24 * 60 * 60;
/** Отказ с понятной причиной и поломка сервера. */
const HTTP_REFUSED = 400;
const HTTP_FAILED = 500;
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

/** История частями. from и to: моменты по UTC, второй не входит. user: чьи действия. before: номер самого старого из показанных. */
app.get("/api/events", async (c) => {
  const { from, to, user, before } = c.req.query();
  return c.json(
    await readEvents(c.env.DB, {
      from: from ? moment(from) : undefined,
      to: to ? moment(to) : undefined,
      user,
      before: before ? int(Number(before), 0) : undefined,
    }),
  );
});

/** Все картинки и где какая используется. */
app.get("/api/images", async (c) => c.json(await readImages(c.env.DB, c.env.FILES)));

/** Все данные для экспорта: файл из них собирает экран. */
app.get("/api/export", async (c) => c.json(await readExport(c.env.DB)));

/** Пояс того, кто прислал запрос. В историю не попадает. Пустое значение: как на устройстве. */
app.post("/api/timezone", async (c) => {
  const { timezone } = await fields(c);
  const { meta } = await c.env.DB.prepare("UPDATE users SET timezone = ? WHERE id = ?")
    .bind(timezone ? timeZone(timezone) : null, c.req.header("x-user") ?? "")
    .run();
  must(meta.changes, "no_user");
  return c.json(await readState(c.env.DB));
});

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
      if (tx.droppedFiles.length) await c.env.FILES.delete(tx.droppedFiles).catch(console.error);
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
  if (type === "undo") return write(c, (tx) => tx.revertLast(p.seq, async (file) => !!(await c.env.FILES.head(file))));
  must(isAction(type), "not_found");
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

async function imageBody(c: Context<Env>): Promise<ArrayBuffer> {
  must(Number(c.req.header("content-length") ?? 0) <= MAX_FILE_BYTES, "file_too_big");
  const body = await c.req.arrayBuffer();
  must(body.byteLength <= MAX_FILE_BYTES, "file_too_big");
  return body;
}

/** Сохраняет картинку и записывает её имя. Не записалось или это повтор запроса: новый файл не нужен, прежний на месте. */
async function writeImage(c: Context<Env>, work: (tx: Tx, key: string) => Promise<void>) {
  const key = await storeImage(c.env.FILES, await imageBody(c));
  let isUsed = false;
  try {
    return await write(c, async (tx) => {
      await work(tx, key);
      isUsed = true;
    });
  } finally {
    if (!isUsed) await c.env.FILES.delete(key);
  }
}

/** Макет полотна. Старый файл не удаляем, чтобы работала отмена. */
app.post("/api/canvases/:id/mockup", (c) =>
  writeImage(c, async (tx, key) => {
    const canvas = await tx.get("canvases", c.req.param("id"));
    must(isOnFrame(canvas), "wrong_stage");
    await changeMockup(tx, canvas, key, c.req.query("mirrored") === "1");
    await tx.commit("canvas.mockup", { number: canvas.number });
  }),
);

/** Фото ковра на любом этапе. Прежнее удаляется. */
app.post("/api/rugs/:id/photo", (c) =>
  writeImage(c, async (tx, key) => {
    const rug = await tx.get("rugs", c.req.param("id")),
      isReplaced = await tx.setPhoto(rug.id, key);
    await tx.commit(isReplaced ? "rug.photo_replace" : "rug.photo_add", { rug: rug.name });
  }),
);

app.get("/api/files/:key{[0-9a-f-]+\\.(jpg|png)}", async (c) => {
  const key = c.req.param("key"),
    file = await c.env.FILES.get(key);
  if (!file) return c.notFound();
  return new Response(await file.arrayBuffer(), {
    headers: {
      "content-type": key.endsWith("png") ? "image/png" : "image/jpeg",
      "cache-control": `private, max-age=${YEAR_S}, immutable`,
      "x-content-type-options": "nosniff",
    },
  });
});

app.onError((e, c) => {
  if (e instanceof AppError) return c.json({ error: e.code, subject: e.subject } satisfies Refusal, HTTP_REFUSED);
  if (e instanceof SyntaxError) return c.json({ error: "bad_input" } satisfies Refusal, HTTP_REFUSED);
  console.error(e);
  return c.json({ error: "server" } satisfies Refusal, HTTP_FAILED);
});

export default app;
