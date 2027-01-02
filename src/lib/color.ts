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

/** Цвет так, как его видит глаз: светлота, от зелёного к красному и от синего к жёлтому. Формулы OKLab. */
export type Lab = { l: number; a: number; b: number };
export function oklab(color: Rgb): Lab {
  const [r, g, b] = color.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const long = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    medium = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    short = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    l: 0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    a: 1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    b: 0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
  };
}

/** То же светлотой, насыщенностью и оттенком в градусах. */
export function oklch(color: Rgb) {
  const { l, a, b } = oklab(color);
  return { l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}
