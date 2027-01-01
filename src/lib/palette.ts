// Палитры для «Ещё». Выбор хранится на устройстве. Значения цветов в style.css: тёмная в @theme, остальные в блоках [data-palette].
// До первой отрисовки её ставит короткий скрипт в index.html, иначе при открытии мигал бы тёмный фон. Ключ там тот же.
const KEY = "palette";

/** Цвета кружков в выборе: от фона к тексту, самые узнаваемые. Первая палитра основная. */
export const PALETTES = {
  dark: ["#1f1f1d", "#ff9a4d", "#8fcfa8", "#f3f2ee"],
  light: ["#f4f3f0", "#ff9a4d", "#1f7347", "#1f1e1c"],
  pine: ["#17211f", "#ffb547", "#7fd8b4", "#eef4f1"],
  amethyst: ["#0e0b1d", "#5a3b8c", "#8b7cc7", "#c9c2e3"],
  plum: ["#00030e", "#5e3a5c", "#b47a9a", "#f3e9ec"],
} as const;
export type Palette = keyof typeof PALETTES;

export function savedPalette(): Palette {
  const saved = localStorage.getItem(KEY) ?? "";
  return Object.hasOwn(PALETTES, saved) ? (saved as Palette) : "dark";
}

/** Красит экран и полосу браузера на телефоне. */
export function applyPalette(palette: Palette) {
  const root = document.documentElement;
  root.dataset.palette = palette;
  const paper = getComputedStyle(root).getPropertyValue("--color-paper").trim();
  if (paper) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", paper);
}
export function choosePalette(palette: Palette) {
  localStorage.setItem(KEY, palette);
  applyPalette(palette);
}
