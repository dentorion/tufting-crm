import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { type Context, Hono } from "hono";
import { actions } from "./actions";
import { AppError, Tx } from "./tx";

type Env = { DB: D1Database; FILES: R2Bucket };
const MAX_FILE = 10 * 1024 * 1024;
const app = new Hono<{ Bindings: Env }>();

async function state(db: D1Database) {
  const q = (sql: string) => db.prepare(sql);
  const r = await db.batch<any>([
    q("SELECT * FROM users ORDER BY name"),
    q("SELECT * FROM yarns"),
    q("SELECT id, yarn_id, full_g, weight_g, state, rug_id FROM skeins WHERE state <> 'used' ORDER BY weight_g = full_g, weight_g"),
    q("SELECT m.*, COALESCE(SUM(v.qty),0) AS qty FROM materials m LEFT JOIN moves v ON v.material_id = m.id GROUP BY m.id ORDER BY m.kind, m.name"),
    q("SELECT * FROM shops ORDER BY name"),
    q("SELECT * FROM purchases ORDER BY bought_on DESC, rowid DESC LIMIT 100"),
    q("SELECT * FROM canvases ORDER BY number DESC"),
    q(`SELECT r.*, COALESCE((SELECT SUM(grams) FROM yarn_usage WHERE rug_id = r.id),0) AS yarn_g,
         COALESCE((SELECT SUM(cost) FROM yarn_usage WHERE rug_id = r.id),0) - COALESCE((SELECT SUM(cost) FROM moves WHERE rug_id = r.id),0) AS cost
       FROM rugs r ORDER BY r.rowid`),
    q("SELECT e.seq, e.at, u.name AS user, e.type, e.data, e.undone, e.undo IS NOT NULL AS can_undo FROM events e JOIN users u ON u.id = e.user_id ORDER BY e.seq DESC LIMIT 100"),
    q("SELECT * FROM frames ORDER BY name"),
    q("SELECT * FROM purchase_items ORDER BY rowid"),
    // Закупки с нулевой ценой (то, что уже лежало на складе) среднюю не занижают.
    q("SELECT ROUND(SUM(p.total) * 100.0 / SUM(p.qty * y.skein_g)) AS price FROM purchase_items p JOIN yarns y ON y.id = p.yarn_id WHERE p.total > 0"),
  ]);
  const [users, yarns, skeins, materials, shops, purchases, canvases, rugs, events, frames, items, yarnPrice] = r.map((x) => x.results);
  return { yarn_price_100g: yarnPrice[0].price, users, frames, yarns, skeins, materials, shops, purchases: purchases.map((p) => ({ ...p, items: items.filter((i) => i.purchase_id === p.id) })), canvases, rugs, events: events.map((e) => ({ ...e, data: JSON.parse(e.data) })) };
}

app.get("/api/state", async (c) => c.json(await state(c.env.DB)));

app.post("/api/users", async (c) => {
  const { name } = (await c.req.json()) as { name?: unknown };
  if (typeof name !== "string" || !name.trim() || name.trim().length > 60) throw new AppError("bad_input");
  await c.env.DB.prepare("INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)").bind(crypto.randomUUID(), name.trim()).run();
  return c.json(await state(c.env.DB));
});

type Ctx = Context<{ Bindings: Env }>;
/** Выполняет изменение от имени пользователя и отдаёт свежие данные. */
async function write(c: Ctx, work: (tx: Tx) => Promise<void>) {
  const user = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(c.req.header("x-user") ?? "").first<{ id: string }>();
  if (!user) throw new AppError("no_user");
  // Если кто-то записал раньше нас, номер события занят: перечитываем данные и пробуем снова.
  for (let attempt = 0; ; attempt++) {
    try {
      await work(await Tx.open(c.env.DB, user.id));
      return c.json(await state(c.env.DB));
    } catch (e) {
      if (attempt < 4 && e instanceof Error && /UNIQUE constraint failed: events\.seq/.test(e.message)) continue;
      throw e;
    }
  }
}

app.post("/api/act/:type", async (c) => {
  const type = c.req.param("type");
  const p = (await c.req.json()) as Record<string, any>;
  if (type !== "undo" && !Object.hasOwn(actions, type)) throw new AppError("not_found");
  return write(c, async (tx) => (type === "undo" ? tx.revertLast(p.seq) : tx.commit(type, await actions[type](tx, p))));
});

/** Макет полотна. Старый файл не удаляем, чтобы работала отмена. */
app.post("/api/canvases/:id/mockup", async (c) => {
  if (Number(c.req.header("content-length") ?? 0) > MAX_FILE) throw new AppError("file_too_big");
  const body = await c.req.arrayBuffer(), head = new Uint8Array(body.slice(0, 4));
  if (body.byteLength > MAX_FILE) throw new AppError("file_too_big");
  const ext = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? "jpg" : head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 ? "png" : null;
  if (!ext) throw new AppError("bad_image");
  const key = `${crypto.randomUUID()}.${ext}`;
  return write(c, async (tx) => {
    const canvas = await tx.get("canvases", c.req.param("id"));
    if (canvas.stage !== "tufting" && canvas.stage !== "glued") throw new AppError("wrong_stage");
    await c.env.FILES.put(key, body);
    tx.update("canvases", canvas, { mockup: key });
    await tx.commit("canvas.mockup", { number: canvas.number });
  });
});

app.get("/api/files/:key{[0-9a-f-]+\\.(jpg|png)}", async (c) => {
  const key = c.req.param("key"), file = await c.env.FILES.get(key);
  if (!file) return c.notFound();
  return new Response(await file.arrayBuffer(), { headers: { "content-type": key.endsWith("png") ? "image/png" : "image/jpeg", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
});

app.onError((e, c) => {
  if (e instanceof AppError) return c.json({ error: e.code }, 400);
  if (e instanceof SyntaxError) return c.json({ error: "bad_input" }, 400);
  console.error(e);
  return c.json({ error: "server" }, 500);
});

export default app;
