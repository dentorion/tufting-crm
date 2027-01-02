// Отбор истории по дням. День считаем в поясе человека, а время событий хранится по UTC, поэтому границы переводим.

const YEAR_LENGTH = 4;
/** День ровно год назад: с него считаем последние 12 месяцев. Дни сравниваем как строки, поэтому 29 февраля не мешает. */
export const yearBefore = (day: string) => `${Number(day.slice(0, YEAR_LENGTH)) - 1}${day.slice(YEAR_LENGTH)}`;

/** Последние N дней: календарные, вместе с сегодняшним. */
export const LAST_DAYS = [1, 7, 30, 90] as const;
type LastDays = (typeof LAST_DAYS)[number];

/** Дни «2026-12-24», оба входят. Пустая строка: с этой стороны без границы. */
export type DaysFilter =
  | { kind: "all" }
  | { kind: "last"; days: LastDays }
  | { kind: "day"; day: string }
  | { kind: "range"; from: string; to: string };

/** Моменты по UTC: from входит, to уже нет. */
export type Bounds = { from?: string; to?: string };

/** Раньше событий быть не может. Пока год дописывают, в поле стоит «0002», такие дни сводим к этому. */
const FIRST_DAY = "2000-01-01";

const toWall = (at: number, zone?: string) =>
  Date.parse(`${new Date(at).toLocaleString("sv-SE", { timeZone: zone }).replace(" ", "T")}Z`);

/** Полночь, с которой в этом поясе начинается день. */
function startOf(day: string, zone?: string): string {
  const midnight = Date.parse(day < FIRST_DAY ? FIRST_DAY : day);
  // Первый шаг берёт сдвиг пояса рядом с полночью, второй поправляет его, если между ними перевели часы.
  let at = midnight;
  for (let step = 0; step < 2; step++) at -= toWall(at, zone) - midnight;
  return new Date(at).toISOString();
}

/** День через n дней, при отрицательном n раньше. */
export function addDays(day: string, n: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, day.length);
}

/** Границы отбора. today и zone: сегодняшний день и пояс того, кто смотрит. */
export function boundsOf(filter: DaysFilter, today: string, zone?: string): Bounds {
  const between = (from: string, to: string): Bounds => ({
    from: from ? startOf(from, zone) : undefined,
    to: to ? startOf(addDays(to, 1), zone) : undefined,
  });
  switch (filter.kind) {
    case "all":
      return {};
    case "last":
      return between(addDays(today, 1 - filter.days), "");
    case "day":
      return between(filter.day, filter.day);
    case "range":
      return between(filter.from, filter.to);
  }
}
