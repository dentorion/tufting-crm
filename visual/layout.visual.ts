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
/** С этой ширины есть боковое меню, и рамы делят ряд с «Заканчивается»: их блок становится уже. */
const MENU_WIDTH = 1024;
const HOME_GRIDS = {
  главная: HOME,
  верх: `${HOME} > :first-child`,
  рамы: `${HOME} > :first-child > :first-child`,
  этапы: `${HOME} > section[aria-label="Ковры"]`,
};
const PAGES = [
  "stock/canvas",
  "stock/yarn",
  "stock/rugs",
  "stock/listed",
  "stock/sold",
  "stock/gifted",
  "stock/plan",
  "stock/writeoffs",
].concat([
  "frame",
  "buy",
  "more",
  "more/yarn",
  "more/history",
  "more/norms",
  "more/ads",
  "more/production",
  "more/reports",
  "more/reports/all",
  "more/reports/all/materials",
  "more/reports/all/stock",
  "more/export",
  "more/import",
]);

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
      total = 0,
      before = 0;
    for (const [width, { grids }] of seen) {
      if (!grids[grid].items.length) continue;
      const now = columnsOf(grids[grid]),
        wide = grids[grid].box.w;
      if (grid === "рамы" && width >= MENU_WIDTH && before < MENU_WIDTH) [columns, total] = [0, 0];
      if (now < columns) found.push(`${width}: ${grid}, колонок было ${columns}, стало ${now}`);
      if (wide < total - 1) found.push(`${width}: ${grid}, окно шире, а блок уже: ${total} → ${wide}`);
      // С боковым меню рамы это квадраты: ряд они не растягивают.
      const isSquares = grid === "рамы" && width >= MENU_WIDTH;
      for (const x of faults(grids[grid]))
        if (!isSquares || !x.includes("не до края")) found.push(`${width}: ${grid}, ${x}`);
      [columns, total, before] = [now, wide, width];
    }
  }
  expect(found).toEqual([]);
}

test("главная: пустая база", () => checkHome("empty"));
test("главная: одна рама", async () => {
  await oneFrame();
  await checkHome("one");

  // С боковым меню и карточка рамы, и макет на ней квадратные, а высота у неё как у соседнего блока.
  await browser.open(`${site.url}/#home`);
  for (const width of [MENU_WIDTH, 1280, 1920]) {
    await browser.setWidth(width);
    const { square, card, neighbour } = await browser.run<
      Record<"square" | "card" | "neighbour", { w: number; h: number }>
    >(`
      const box = (e) => { const { width, height } = e.getBoundingClientRect(); return { w: width, h: height }; };
      const row = document.querySelector("${HOME_GRIDS.верх}"), card = row.querySelector("a");
      return { square: box(card.firstElementChild.firstElementChild), card: box(card), neighbour: box(row.lastElementChild) };`);
    expect(Math.abs(square.w - square.h)).toBeLessThan(1);
    expect(Math.abs(card.w - card.h)).toBeLessThan(1);
    expect(square.h).toBeGreaterThan(card.h / 2);
    expect(Math.abs(card.h - neighbour.h)).toBeLessThan(1);
  }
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
    const seen = await sweep(page, page.replaceAll("/", "-"), {}, everyOther);
    found.push(...readable(seen).map((x) => `${page} ${x}`));
  }
  // Диаграмма цен и её таблица: блок раскрыт.
  const expand = `document.querySelector("main summary").click();`,
    asTable = `${expand} await new Promise((r) => setTimeout(r, 100));
      [...document.querySelectorAll("main button")].find((b) => b.innerText === "Таблицей").click();`;
  for (const [name, prepare] of Object.entries({ "buy-prices": expand, "buy-table": asTable })) {
    const seen = await sweep("buy/yarn", name, {}, everyOther, prepare);
    found.push(...readable(seen).map((x) => `${name} ${x}`));
  }
  expect(found).toEqual([]);
});

test("пряжа: окна ковра и склада, подсказка: без прокрутки вбок и сжатого текста", async () => {
  await fill();
  const found: string[] = [],
    some = WIDTHS.filter((_, i) => i % 4 === 0),
    press = (text: string) =>
      `[...document.querySelectorAll("main button, main summary")].find((b) => b.innerText.includes("${text}")).click();
      await new Promise((r) => setTimeout(r, 300));`;
  for (const [name, page, prepare] of [
    ["settle", "frame", press("Сдать остатки")],
    ["take", "frame", press("Взять ещё")],
    ["back", "frame", press("Вернуть")],
    ["hint", "frame", press("Подсказка по пряже")],
    ["shelf", "stock/yarn", `document.querySelector('main button[title^="Himalaya"]').click();`],
  ]) {
    const seen = await sweep(page, name, {}, some, prepare);
    found.push(...readable(seen).map((x) => `${name} ${x}`));
  }
  expect(found).toEqual([]);
});

test("раскрытая карточка ковра не растягивает соседнюю", async () => {
  await fill();
  await browser.setWidth(1280);
  for (const page of ["frame", "stock/listed"]) {
    await browser.open(`${site.url}/#${page}`);
    const [before, after] = await browser.run<[number[], number[]]>(`
      const grid = document.querySelector("main summary").closest("main .grid.items-start:not(:has(.grid.items-start))"),
        heights = () => [...grid.children].map((x) => Math.round(x.getBoundingClientRect().height)),
        before = heights(),
        card = [...grid.children].find((x) => x.querySelector("summary"));
      card.querySelector("summary").click();
      await new Promise((r) => setTimeout(r, 500));
      const after = heights();
      return [before, after];`);
    expect(before.length, page).toBeGreaterThan(1);
    expect(
      before.filter((h, i) => h !== after[i]),
      page,
    ).toHaveLength(1);
  }
});

test("рапорты: другой период и вид не сдвигают страницу, а другой раздел открывается сверху", async () => {
  await fill();
  await browser.setWidth(400);
  await browser.open(`${site.url}/#more/reports/2026/stock`);
  const after = (action: string) =>
    browser.run<[number, string]>(`${action}
      await new Promise((r) => setTimeout(r, 100));
      return [Math.round(scrollY), location.hash];`);
  const press = (label: string) =>
    `[...document.querySelectorAll("main button")].find((b) => (b.ariaLabel ?? b.innerText.trim()) === "${label}").click();`;
  const [bottom] = await after("scrollTo(0, 600);");
  expect(bottom).toBe(600);
  expect(await after(press("Квартал"))).toEqual([600, "#more/reports/2026-q4/stock"]);
  expect(await after(press("Предыдущий период"))).toEqual([600, "#more/reports/2026-q3/stock"]);
  expect(await after(`location.hash = "#stock/rugs";`)).toEqual([0, "#stock/rugs"]);
});

test("«Главная»: из «Продаж» к самому ковру и за месяц, «Назад» возвращает на то же место", async () => {
  await fill();
  await browser.setWidth(400);
  await browser.open(`${site.url}/#home`);
  /** Нажимает ссылку «Главной», потом «Назад». Отдаёт адрес, текст страницы и на сколько сместилась «Главная». */
  const visit = (link: string) =>
    browser.run<[string, string, number]>(`const wait = () => new Promise((r) => setTimeout(r, 300));
      const a = document.querySelector('main a[href^="${link}"]');
      a.scrollIntoView({ block: "center" });
      await wait();
      const top = scrollY;
      a.click();
      await wait();
      const [hash, text] = [location.hash, (document.querySelector(".arrived h3") ?? document.querySelector("main")).innerText];
      history.back();
      await wait();
      return [hash, text, Math.round(scrollY - top)];`);
  const [rug, name, moved] = await visit("#stock/sold/");
  expect(rug).toMatch(/^#stock\/sold\/.+/);
  expect([name.includes("\n"), moved]).toEqual([false, 0]);
  const [month, page, movedAgain] = await visit("#stock/sold?period=");
  expect(month).toMatch(/period=\d{4}-\d\d$/);
  expect([page.includes("Какой месяц"), movedAgain]).toEqual([true, 0]);
});
