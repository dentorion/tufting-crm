// Что считается одной и той же пряжей. Общее для сервера и экранов.
type Names = { brand: string; model: string; color: string };

const plain = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase();
/** Одинаковы ли названия для человека: регистр и лишние пробелы не важны. SQLite с кириллицей так не умеет. */
export const sameName = (a: string, b: string) => plain(a) === plain(b);

/** Одна пряжа это фирма, модель и цвет. Вес мотка сюда не входит: он свой у каждого мотка. */
export const sameYarn = (a: Names, b: Names) =>
  sameName(a.brand, b.brand) && sameName(a.model, b.model) && sameName(a.color, b.color);

/** «YarnArt Norway 30», как на этикетке. */
export const yarnName = (y: Names) => [y.brand, y.model, y.color].filter(Boolean).join(" ");
