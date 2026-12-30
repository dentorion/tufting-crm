import { createContext, useContext, useRef, useState } from "react";
import type { ErrorCode, Refusal } from "../../shared/errors";
import type { ActionType } from "../../shared/events";
import type { State, User } from "../../shared/types";
import { t } from "../i18n";

/** Столько помним действие без ответа. Позже такое же считаем новым. */
const RETRY_MS = 5 * 60_000;
/** Ответ не пришёл, но сервер мог успеть записать. Повтор уходит с тем же номером, и второй раз он не запишется.
 *  Файлы не сравниваем: повторная загрузка картинки учёт не меняет. */
let unanswered: { action: string; id: string; at: number } | null = null;

function requestId(action: string): string {
  if (unanswered?.action === action && Date.now() - unanswered.at < RETRY_MS) return unanswered.id;
  return newId();
}

/** Сервер отказал. code: почему, текст берём из словаря. subject: о какой записи речь. */
export class RefusedError extends Error {
  constructor(
    readonly code: ErrorCode,
    subject = "",
  ) {
    super(t(`err.${code}`, { name: subject }));
  }
}

/** Без body читает данные, с body отправляет действие или файл. */
export async function request<T = State>(path: string, body?: object | Blob, user = ""): Promise<T> {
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
  if (!res.ok) {
    const { error, subject } = json as Refusal;
    throw new RefusedError(error, subject);
  }
  return json as T;
}

export type Act = (type: ActionType | "undo", body: object) => Promise<void>;
export type App = {
  s: State;
  act: Act;
  upload: (path: string, file: Blob) => Promise<void>;
  /** Загружает проверенный файл «Экспорта». */
  importFile: (doc: object) => Promise<void>;
  /** Кто сейчас работает. */
  me: User;
  setZone: (timezone: string | null) => Promise<void>;
  /** Переключает человека на этом устройстве. */
  setMe: (id: string) => void;
};
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

/** Действие по кнопке без окна: ошибку показывает сам экран. */
export function useRun() {
  const { act } = useApp();
  const [error, setError] = useState("");
  const run = (type: Parameters<Act>[0], body: object) => {
    setError("");
    act(type, body).catch((e: Error) => setError(e.message));
  };
  return { error, run };
}

/** Предупреждения сервера, с которыми можно согласиться, и поле запроса, которое значит согласие. */
const consents: Partial<Record<string, object>> = { yarn_merge: { merge: true }, similar_name: { new_name: true } };
/** Действие, перед которым сервер может переспросить: две записи пряжи станут одной или название похоже на старое.
 *  Повторное нажатие с теми же полями значит согласие. */
export function useActWithConsent() {
  const { act } = useApp();
  const agreed = useRef({ key: "", fields: {} });
  return async (type: ActionType, body: object) => {
    const key = JSON.stringify([type, body]),
      fields = agreed.current.key === key ? agreed.current.fields : {};
    try {
      await act(type, { ...body, ...fields });
      agreed.current = { key: "", fields: {} };
    } catch (e) {
      const consent = e instanceof RefusedError && consents[e.code];
      if (consent) agreed.current = { key, fields: { ...fields, ...consent } };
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
