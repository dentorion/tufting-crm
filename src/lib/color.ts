// Цвет в виде кода: «#fff» или «14FF00».
export type Rgb = readonly [number, number, number];

/** Код от человека: с # и без, 3 или 6 знаков. null: это ещё не код или с ошибкой. */
export function parseColor(text: string): Rgb | null {
  const code = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())?.[1];
  if (!code) return null;
  const full = code.length === 3 ? code.replace(/./g, "$&$&") : code,
    channel = (i: number) => parseInt(full.slice(2 * i, 2 * i + 2), 16);
  return [channel(0), channel(1), channel(2)];
}

export const colorCode = (color: Rgb) =>
  `#${color.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
