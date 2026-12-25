import { ru } from "./ru";

export type Key = keyof typeof ru;
/** Новый язык = ещё один словарь с теми же ключами. */
const dictionaries = { ru };
export const lang: keyof typeof dictionaries = "ru";

export function t(key: Key, params: Record<string, string | number> = {}): string {
  return (dictionaries[lang][key] ?? key).replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ""));
}
