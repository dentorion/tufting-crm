// Замеры на открытой странице. Функции уходят в браузер текстом, поэтому снаружи ничего не берут.

export type Box = { x: number; y: number; w: number; h: number };
export type Grid = { box: Box; items: Box[] };
export type Look = { sideScroll: number; cut: string[]; grids: Record<string, Grid> };

/** grids: какие сетки обмерить, название и селектор. */
export function look(grids: Record<string, string>): Look {
  const box = (el: Element) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return { x: left, y: top + scrollY, w: width, h: height };
  };
  /** Меньше букв в строке: текст стоит столбиком. Короткие слова не в счёт. */
  const [MIN_LETTERS, LONG_TEXT] = [4, 8];
  /** Текст, который не помещается по ширине: вылез из своего блока, обрезан им или сжат в столбик. */
  const cut: string[] = [];
  const texts = document.createTreeWalker(document.querySelector("#root")!, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode as Text;
    if (!node.data.trim() || node.parentElement!.closest("option, .sr-only")) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, right, top, width } = range.getBoundingClientRect();
    if (!width) continue;
    const letters = node.data.trim().length;
    if (letters >= LONG_TEXT && letters / range.getClientRects().length < MIN_LETTERS) cut.push(node.data.trim());
    for (let el = node.parentElement; el && el.id !== "root"; el = el.parentElement) {
      const style = getComputedStyle(el),
        edge = el.getBoundingClientRect();
      if (/auto|scroll/.test(style.overflowX)) break; // такой список листают вбок намеренно
      if (style.textOverflow === "ellipsis" && el.closest("[title]")) break; // сокращено намеренно, целиком в подсказке
      const holds = style.overflowX !== "visible" || parseFloat(style.borderRightWidth) > 0 || el.tagName === "MAIN";
      if (!holds) continue;
      // Целиком за краем: так скрывают лишние строки списка.
      if (left >= edge.right || top >= edge.bottom) break;
      if (right > edge.right + 1 || left < edge.left - 1) {
        cut.push(node.data.trim());
        break;
      }
    }
  }
  /** Блоки сетки в том порядке, в каком их ставит order. Обёртка с display: contents сама места не занимает, вместо неё её блоки. */
  const itemsOf = (el: Element): Element[] =>
    [...el.children]
      .flatMap((x) => (getComputedStyle(x).display === "contents" ? [...x.children] : [x]))
      .sort((a, b) => Number(getComputedStyle(a).order) - Number(getComputedStyle(b).order));
  const measured: Record<string, Grid> = {};
  for (const [name, selector] of Object.entries(grids)) {
    const el = document.querySelector(selector);
    if (!el) throw new Error(`Нет блока ${name}: ${selector}`);
    // Сетка, которая на этой ширине распалась, меряется вместе с внешней.
    const isGrid = getComputedStyle(el).display !== "contents";
    measured[name] = {
      box: box(el),
      items: isGrid
        ? itemsOf(el)
            .map(box)
            .filter((x) => x.w)
        : [],
    };
  }
  const scrolled = [document.documentElement, ...document.querySelectorAll("dialog[open] .scroll-area")];
  const sideScroll = Math.max(...scrolled.map((x) => x.scrollWidth - x.clientWidth));
  return { sideScroll, cut, grids: measured };
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1.5;

/** Ряды сетки сверху вниз. */
function rowsOf(items: Box[]): Box[][] {
  const rows: Box[][] = [];
  for (const x of items) {
    const row = rows.find((r) => near(r[0].y, x.y));
    if (row) row.push(x);
    else rows.push([x]);
  }
  return rows.sort((a, b) => a[0].y - b[0].y);
}
export const columnsOf = (grid: Grid) => Math.max(...rowsOf(grid.items).map((r) => r.length));

/** Что в сетке не так. Пусто: блоки идут по порядку, ряды заполнены от края до края, высота в ряду одна. */
export function faults({ box, items }: Grid): string[] {
  const rows = rowsOf(items),
    found: string[] = [];
  const read = rows.flatMap((r) => [...r].sort((a, b) => a.x - b.x));
  if (read.some((x, i) => x !== items[i])) found.push("порядок блоков другой");
  const gaps: number[] = [];
  rows.forEach((row, i) => {
    const n = i + 1,
      last = row[row.length - 1];
    if (row.some((x) => !near(x.h, row[0].h))) found.push(`ряд ${n}: разная высота`);
    if (!near(row[0].x, box.x) || !near(last.x + last.w, box.x + box.w)) found.push(`ряд ${n}: не до края`);
    row.slice(1).forEach((x, j) => gaps.push(x.x - row[j].x - row[j].w));
    if (i) gaps.push(row[0].y - Math.max(...rows[i - 1].map((x) => x.y + x.h)));
  });
  if (gaps.some((x) => x < 0)) found.push("блоки наложились");
  if (gaps.some((x) => !near(x, gaps[0]))) found.push("разные промежутки");
  // Внутренние края рядов, где колонок поровну, стоят на одной линии.
  for (const row of rows) {
    const same = rows.find((r) => r.length === row.length)!;
    if (row.some((x, i) => !near(x.x, same[i].x))) found.push("края колонок не совпали");
  }
  return [...new Set(found)];
}
