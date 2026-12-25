import { createContext, useContext, useState } from "react";
import type { State, User } from "../../shared/types";
import { type Key, t } from "../i18n";

/** Без body читает данные, с body отправляет действие или файл. */
export async function request(path: string, body?: object | Blob, user = ""): Promise<State> {
  const isFile = body instanceof Blob;
  const options: RequestInit = body
    ? {
        method: "POST",
        headers: { "content-type": isFile ? body.type : "application/json", "x-user": user },
        body: isFile ? body : JSON.stringify(body),
      }
    : {};
  let res: Response, json: unknown;
  try {
    res = await fetch(`/api/${path}`, options);
    json = await res.json();
  } catch {
    throw new Error(t("err.network"));
  }
  if (!res.ok) throw new Error(t(`err.${(json as { error: string }).error}` as Key));
  return json as State;
}

export type App = {
  s: State;
  act: (type: string, body: object) => Promise<void>;
  upload: (path: string, file: Blob) => Promise<void>;
  /** Кто сейчас работает. */
  me: User;
  setZone: (timezone: string | null) => Promise<void>;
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

/** crypto.randomUUID работает только по HTTPS, а с телефона приложение открывают по обычному http. */
export const newId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");

/** Адрес загруженной картинки. */
export const fileUrl = (key: string) => `/api/files/${key}`;
