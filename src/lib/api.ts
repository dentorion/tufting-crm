import { createContext, useContext, useRef, useState } from "react";
import type { UserIcon } from "../../shared/domain";
import type { State, User } from "../../shared/types";
import { type Key, t } from "../i18n";

/** Столько помним действие без ответа. Позже такое же считаем новым. */
const RETRY_MS = 5 * 60_000;
/** Ответ не пришёл, но сервер мог успеть записать. Повтор уходит с тем же номером, и второй раз он не запишется.
 *  Файлы не сравниваем: повторная загрузка картинки учёт не меняет. */
let unanswered: { action: string; id: string; at: number } | null = null;

function requestId(action: string): string {
  if (unanswered?.action === action && Date.now() - unanswered.at < RETRY_MS) return unanswered.id;
  return newId();
}

/** Сервер отказал. code: почему, текст берём из словаря. */
class RefusedError extends Error {
  constructor(readonly code: string) {
    super(t(`err.${code}` as Key));
  }
}

/** Без body читает данные, с body отправляет действие или файл. */
export async function request(path: string, body?: object | Blob, user = ""): Promise<State> {
  const isFile = body instanceof Blob,
    content = isFile ? body : JSON.stringify(body);
  const action = `${user} ${path} ${content}`,
    id = isFile ? newId() : requestId(action);
  const options: RequestInit = body
    ? {
        method: "POST",
        headers: { "content-type": isFile ? body.type : "application/json", "x-user": user, "x-request": id },
        body: content,
      }
    : {};
  let res: Response, json: unknown;
  try {
    res = await fetch(`/api/${path}`, options);
    json = await res.json();
  } catch {
    if (body && !isFile) unanswered = { action, id, at: Date.now() };
    throw new Error(t("err.network"));
  }
  if (body) unanswered = null;
  if (!res.ok) throw new RefusedError((json as { error: string }).error);
  return json as State;
}

export type App = {
  s: State;
  act: (type: string, body: object) => Promise<void>;
  upload: (path: string, file: Blob) => Promise<void>;
  /** Кто сейчас работает. */
  me: User;
  setZone: (timezone: string | null) => Promise<void>;
  setIcon: (icon: UserIcon) => Promise<void>;
};
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

/** Действие по кнопке без окна: ошибку показывает сам экран. */
export function useRun() {
  const { act } = useApp();
  const [error, setError] = useState("");
  const run = (type: string, body: object) => {
    setError("");
    act(type, body).catch((e: Error) => setError(e.message));
  };
  return { error, run };
}

/** Действие, после которого две записи пряжи могут стать одной. Первый раз сервер об этом предупреждает,
 *  а повторное нажатие с теми же полями значит согласие. */
export function useActWithMerge() {
  const { act } = useApp();
  const warned = useRef("");
  return async (type: string, body: object) => {
    const key = JSON.stringify(body);
    try {
      await act(type, warned.current === key ? { ...body, merge: true } : body);
    } catch (e) {
      if (e instanceof RefusedError && e.code === "yarn_merge") warned.current = key;
      throw e;
    }
  };
}

/** crypto.randomUUID работает только по HTTPS, а с телефона приложение открывают по обычному http. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");

/** Адрес загруженной картинки. */
export const fileUrl = (key: string) => `/api/files/${key}`;
