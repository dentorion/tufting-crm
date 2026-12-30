import type { ActionType } from "../../shared/events";
import type { Input } from "../input";
import type { Tx } from "../tx";

/** Действие проверяет ввод, копит изменения в tx и возвращает подробности для истории. */
type Action = (tx: Tx, p: Input) => Promise<object>;
export type Actions = Record<ActionType, Action>;
/** Действия одной темы. Все вместе в index.ts они обязаны составить Actions. */
export type ActionGroup = Partial<Actions>;
