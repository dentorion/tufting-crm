import type { Input } from "../input";
import type { Tx } from "../tx";

/** Действие проверяет ввод, копит изменения в tx и возвращает подробности для истории. */
export type Actions = Record<string, (tx: Tx, p: Input) => Promise<object>>;
