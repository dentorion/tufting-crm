// Установленный Chrome или Edge без окна. Команды идут напрямую по его отладочному протоколу, отдельная библиотека не нужна.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PLACES = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

export async function openBrowser() {
  const path = PLACES.find((x) => x && existsSync(x));
  if (!path) throw new Error("Не нашёл Chrome или Edge. Укажи путь в переменной CHROME");
  const profile = mkdtempSync(join(tmpdir(), "tufting-visual-"));
  const flags = ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run"];
  const chrome = spawn(path, [...flags, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const exited = new Promise((done) => chrome.once("exit", done));
  const port = await new Promise<string>((done, fail) => {
    let log = "";
    chrome.stderr.on("data", (part) => {
      log += part;
      const found = /127\.0\.0\.1:(\d+)/.exec(log);
      if (found) done(found[1]);
    });
    chrome.once("exit", () => fail(new Error(`Браузер не запустился: ${log}`)));
  });
  const tabs = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
    type: string;
    webSocketDebuggerUrl: string;
  }[];
  const socket = new WebSocket(tabs.find((x) => x.type === "page")!.webSocketDebuggerUrl);
  await new Promise((done) => socket.addEventListener("open", done, { once: true }));

  let last = 0;
  const waiting = new Map<number, (answer: any) => void>();
  socket.addEventListener("message", ({ data }) => {
    const answer = JSON.parse(data);
    waiting.get(answer.id)?.(answer);
    waiting.delete(answer.id);
  });
  const send = (method: string, params: object = {}) =>
    new Promise<any>((done, fail) => {
      waiting.set(++last, (x) => (x.error ? fail(new Error(`${method}: ${x.error.message}`)) : done(x.result)));
      socket.send(JSON.stringify({ id: last, method, params }));
    });

  /** Выполняет код на странице и возвращает то, что он вернул. */
  async function run<T>(code: string): Promise<T> {
    const { result, exceptionDetails: failed } = await send("Runtime.evaluate", {
      expression: `(async () => { ${code} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (failed) throw new Error(failed.exception?.description ?? failed.text);
    return result.value;
  }
  await send("Page.enable"); // без этого браузер не выполняет код из beforeLoad
  return {
    run,
    /** Ширина окна меняется без перезагрузки, как когда его тянут мышью. */
    setWidth: (width: number, height = 900) =>
      send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false }),
    /** Код, который выполнится раньше кода страницы. */
    beforeLoad: (source: string) => send("Page.addScriptToEvaluateOnNewDocument", { source }),
    async open(url: string) {
      await send("Page.navigate", { url: "about:blank" });
      await send("Page.navigate", { url });
      await run(`const until = Date.now() + 10_000;
        while (!document.querySelector("nav + main")) {
          if (Date.now() > until) throw new Error("Страница не открылась: " + document.body.innerText);
          await new Promise((r) => setTimeout(r, 50));
        }
        await document.fonts.ready;`);
    },
    async screenshot() {
      return Buffer.from((await send("Page.captureScreenshot")).data, "base64");
    },
    async close() {
      // Ответа не ждём: браузер может закрыться раньше, чем пришлёт его.
      send("Browser.close").catch(() => {});
      await exited;
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}
export type Browser = Awaited<ReturnType<typeof openBrowser>>;
