import { useEffect, useRef } from "react";

/** Запись, которую открыли по ссылке: прокручивает к ней и ненадолго её выделяет.
 *  Возвращает свойства для записи с этим номером, для остальных ничего. */
export function useArrival<T extends HTMLElement>(id?: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" });
  }, [id]);
  return (itemId: string) => (itemId === id ? { ref, className: "arrived" } : {});
}
