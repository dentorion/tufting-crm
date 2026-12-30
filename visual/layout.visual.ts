// Раскладка на всех ширинах окна, числами: без прокрутки вбок, обрезанного текста и скачков.
import { mkdirSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, expect, test } from "vitest";
import { runSql, user } from "../worker/testing";
import { type Browser, openBrowser } from "./browser";
import { fill, oneFrame } from "./data";
import { columnsOf, faults, look, type Look } from "./measure";
import { serve } from "./server";

const WIDTHS = Array.from({ length: 81 }, (_, i) => 320 + i * 20);
/** Папка для снимков, если их просят: SHOTS=путь. */
const { SHOTS } = process.env;
const SHOT_WIDTHS = (process.env.SHOT_WIDTHS ?? "360,740,1040,1280,1600").split(",").map(Number);

const HOME = "main > div:last-child > div";
const HOME_GRIDS = { главная: HOME, рамы: `${HOME} > :first-child`, этапы: `${HOME} > section[aria-label="Ковры"]` };
const PAGES = [
  "stock/canvas",
  "stock/yarn",
  "stock/rugs",
  "stock/listed",
  "stock/sold",
  "stock/gifted",
  "stock/plan",
  "stock/writeoffs",
].concat(["frame", "buy", "more", "more/yarn", "more/history", "more/norms", "more/ads", "more/export", "more/import"]);

let browser: Browser, site: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => {
  await runSql("yarn.sql");
  site = await serve();
  browser = await openBrowser();
  await browser.beforeLoad(`localStorage.setItem("user", "${user}");
    localStorage.setItem("palette", "${process.env.PALETTE ?? "dark"}");`);
});
afterAll(async () => {
  await browser?.close();
  site?.close();
});

/** Проходит страницу по всем ширинам и собирает замеры. */
async function sweep(page: string, name: string, grids: Record<string, string> = {}, widths = WIDTHS, prepare = "") {
  await browser.setWidth(widths[0]);
  await browser.open(`${site.url}/#${page}`);
  if (prepare) await browser.run(prepare);
  const seen: [number, Look][] = [];
  for (const width of widths) {
    await browser.setWidth(width);
    const code = `await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return (${look})(${JSON.stringify(grids)});`;
    seen.push([width, await browser.run<Look>(code)]);
  }
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    for (const width of SHOT_WIDTHS) {
      await browser.setWidth(width, Number(process.env.SHOT_HEIGHT ?? 1500));
      await browser.run("await new Promise((r) => setTimeout(r, 300));");
      writeFileSync(`${SHOTS}/${name}-${width}.png`, await browser.screenshot());
    }
  }
  return seen;
}
/** Общее для всех страниц. */
const readable = (seen: [number, Look][]) =>
  seen.flatMap(([width, { sideScroll, cut }]) => [
    ...(sideScroll > 0 ? [`${width}: прокрутка вбок ${sideScroll}`] : []),
    ...(cut.length ? [`${width}: не поместилось «${cut.join("», «")}»`] : []),
  ]);

/** Главная: ряды ровные, а колонок с шириной окна становится только больше. */
async function checkHome(name: string) {
  const seen = await sweep("home", name, HOME_GRIDS);
  const found = readable(seen);
  for (const grid of Object.keys(HOME_GRIDS)) {
    let columns = 0,
      total = 0;
    for (const [width, { grids }] of seen) {
      const now = columnsOf(grids[grid]),
        wide = grids[grid].box.w;
      if (now < columns) found.push(`${width}: ${grid}, колонок было ${columns}, стало ${now}`);
      if (wide < total - 1) found.push(`${width}: ${grid}, окно шире, а блок уже: ${total} → ${wide}`);
      for (const x of faults(grids[grid])) found.push(`${width}: ${grid}, ${x}`);
      [columns, total] = [now, wide];
    }
  }
  expect(found).toEqual([]);
}

test("главная: пустая база", () => checkHome("empty"));
test("главная: одна рама", async () => {
  await oneFrame();
  await checkHome("one");
});
test("главная: много записей, длинные названия, большие суммы", async () => {
  await fill();
  await checkHome("full");
});
test("остальные страницы: без прокрутки вбок и обрезанного текста", async () => {
  await fill();
  const found: string[] = [],
    everyOther = WIDTHS.filter((_, i) => i % 2 === 0);
  for (const page of PAGES) {
    const seen = await sweep(page, page.replace("/", "-"), {}, everyOther);
    found.push(...readable(seen).map((x) => `${page} ${x}`));
  }
  // Диаграмма цен и её таблица: блок раскрыт.
  const expand = `document.querySelector("main button[aria-expanded]").click();`,
    asTable = `${expand} await new Promise((r) => setTimeout(r, 100));
      [...document.querySelectorAll("main button")].find((b) => b.innerText === "Таблицей").click();`;
  for (const [name, prepare] of Object.entries({ "buy-prices": expand, "buy-table": asTable })) {
    const seen = await sweep("buy/yarn", name, {}, everyOther, prepare);
    found.push(...readable(seen).map((x) => `${name} ${x}`));
  }
  expect(found).toEqual([]);
});
