// Единственное место, где решают, одинаковы ли названия. Сервер применяет это сам, экран только подсказывает заранее.
// SQLite для этого не годится: регистр и порядок букв он понимает только у латиницы.

/** Название таким, каким его храним: без невидимых знаков и лишних пробелов. Регистр остаётся авторским. */
export const cleanName = (s: string) =>
  s
    .normalize("NFC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Название для сравнения и поиска: без разницы в регистре, «ё» и видах тире. */
export const plainName = (s: string) =>
  cleanName(s)
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[\u2010-\u2015\u2212]/g, "-");
/** Есть ли в тексте все слова из поиска, в любом порядке. Пустой поиск подходит всему. */
export function hasWords(text: string, query: string): boolean {
  const plain = plainName(text);
  return plainName(query)
    .split(" ")
    .every((word) => plain.includes(word));
}
/** Для человека это одно и то же название. */
export const sameName = (a: string, b: string) => plainName(a) === plainName(b);

/** Латинские буквы, которые на вид не отличить от русских. */
const LOOKALIKES: Partial<Record<string, string>> = {
  a: "а",
  b: "в",
  c: "с",
  e: "е",
  h: "н",
  k: "к",
  m: "м",
  o: "о",
  p: "р",
  t: "т",
  x: "х",
  y: "у",
};
const outline = (s: string) =>
  plainName(s)
    .replace(/[a-z]/g, (c) => LOOKALIKES[c] ?? c)
    // Знаки и пробелы между цифрами оставляем: «1/2» и «12» это разное.
    .replace(/(?<!\d)[^\p{L}\p{N}]+|[^\p{L}\p{N}]+(?!\d)/gu, "")
    .replace(/(?<![\d.,])0+(?=\d)/g, "");
/** Не одно и то же, но легко спутать: «YarnArt» и «Yarn Art», «30» и «030», русская «с» и латинская «c».
 *  Сами не объединяем, это решает человек. */
export const isSimilarName = (a: string, b: string) => !sameName(a, b) && outline(a) === outline(b);

/** Короче этого слова не сравниваем: «и», «на», «ТТ» есть где угодно. */
const MIN_WORD = 3;
const words = (s: string) => (plainName(s).match(/[\p{L}\p{N}]+/gu) ?? []).filter((x) => x.length >= MIN_WORD);
/** Возможно, это одно и то же: «Лис» и «Рыжий лис». Только чтобы показать первым, решает человек. */
export const isAlikeName = (a: string, b: string) =>
  outline(a) === outline(b) || words(a).some((x) => words(b).includes(x));

const collator = new Intl.Collator("ru", { numeric: true });
/** Порядок в списках: по алфавиту без разницы в регистре, «Рама 2» раньше «Рама 10». */
export const compareNames = (a: string, b: string) => collator.compare(a, b);
export const byName = (a: { name: string }, b: { name: string }) => compareNames(a.name, b.name);
