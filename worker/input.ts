// Проверка того, что прислал экран. Сервер не верит форме: каждое поле проходит через эти функции.
import { cleanName } from "../shared/names";
import { AppError } from "./errors";

export type Input = Record<string, unknown>;

const MAX_INT = 100_000_000;

export const bad = (): never => {
  throw new AppError("bad_input");
};

export const int = (v: unknown, min: number, max = MAX_INT): number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : bad();

/** Поле не заполнили — его нет в запросе. Неверное число приходит как null, и его не принимаем. */
export const optionalInt = (v: unknown, min: number): number | null => (v === undefined ? null : int(v, min));

export function text(v: unknown, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  return s && s.length <= max ? s : bad();
}
/** Название чего угодно: лишние пробелы и невидимые знаки убираем до записи. */
export const title = (v: unknown, max: number): string => text(typeof v === "string" ? cleanName(v) : v, max);
export const optionalTitle = (v: unknown, max: number): string => (v ? title(v, max) : "");
/** Цвет вида #rrggbb. */
export const hexColor = (v: unknown): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : bad());
/** Одни пробелы это тоже пусто. */
export const optionalText = (v: unknown, max: number): string =>
  !v || (typeof v === "string" && !v.trim()) ? "" : text(v, max);

/** Дата вида 2026-12-24. Date.parse молча превращает 31 февраля в 3 марта, поэтому сверяем обратно. */
export function date(v: unknown): string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return bad();
  const d = new Date(v);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) ? v : bad();
}

/** Момент по UTC в том виде, в каком его хранит история: 2026-12-24T23:00:00.000Z. */
export function moment(v: string): string {
  const d = new Date(v);
  return !Number.isNaN(d.getTime()) && d.toISOString() === v ? v : bad();
}

export const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T =>
  allowed.includes(v as T) ? (v as T) : bad();

/** Непустой список без повторов. */
export function uniqueList(v: unknown, max: number): unknown[] {
  const list = Array.isArray(v) ? [...new Set(v)] : [];
  return list.length && list.length <= max ? list : bad();
}

/** Непустой список записей с разными key. */
export function uniqueRecords(v: unknown, max: number, key: (x: Input) => unknown): Input[] {
  const list = uniqueList(v, max).map((x) => (x && typeof x === "object" ? (x as Input) : bad()));
  return new Set(list.map(key)).size === list.length ? list : bad();
}

/** Имя часового пояса, которое знает движок. */
export function timeZone(v: unknown): string {
  try {
    return typeof v === "string" ? new Intl.DateTimeFormat("en", { timeZone: v }).resolvedOptions().timeZone : bad();
  } catch {
    return bad();
  }
}
