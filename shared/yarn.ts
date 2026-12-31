// Что считается одной и той же пряжей. Общее для сервера и экранов.
import { sameName } from "./names";

type Names = { brand: string; model: string; color: string };

export const sameModel = (a: Omit<Names, "color">, b: Omit<Names, "color">) =>
  sameName(a.brand, b.brand) && sameName(a.model, b.model);
/** Одна пряжа это фирма, модель и цвет. Вес мотка сюда не входит: он свой у каждого мотка. */
export const sameYarn = (a: Names, b: Names) => sameModel(a, b) && sameName(a.color, b.color);

/** «YarnArt Norway»: все цвета вместе. */
export const modelTitle = (y: Omit<Names, "color">) => `${y.brand} ${y.model}`.trim();
/** «YarnArt Norway 30», как на этикетке. */
export const yarnName = (y: Names) => [y.brand, y.model, y.color].filter(Boolean).join(" ");
/** То же с цветом словами, для выбора и поиска: «YarnArt Norway 30, черный». */
export const yarnTitle = (y: Names & { color_name: string }) => [yarnName(y), y.color_name].filter(Boolean).join(", ");

/** Цвет новой пряжи, пока его не выбрали. */
export const DEFAULT_HEX = "#d8c3a5";
