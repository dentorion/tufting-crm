// Собранные экраны из dist и настоящий сервер приложения на базе в памяти.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { app, env } from "../worker/testing";

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

/** Только чтение: экраны здесь смотрят, а данные готовит сам тест. */
export async function serve() {
  const server = createServer(async (req, res) => {
    const { pathname } = new URL(req.url!, "http://localhost");
    try {
      if (pathname.startsWith("/api/")) {
        const answer = await app.request(`http://localhost${req.url}`, {}, env);
        res.writeHead(answer.status, { "content-type": answer.headers.get("content-type") ?? "" });
        res.end(Buffer.from(await answer.arrayBuffer()));
        return;
      }
      const file = join("dist", normalize(pathname === "/" ? "index.html" : pathname));
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}
