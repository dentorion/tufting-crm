import { useEffect, useRef, useState } from "react";
import type { Bounds } from "../../shared/days";
import type { EventsPage } from "../../shared/types";
import { request, useApp } from "./api";

/** События за выбранные дни. user: id того, чьи действия нужны, пусто: всех. page пустой, пока ответа нет. С состоянием приходят последние события за всё время:
 *  их показываем сразу, остальное берём с сервера. Появилось новое действие: читаем заново. */
export function useHistory({ from, to }: Bounds, user: string) {
  const { s } = useApp();
  const query = new URLSearchParams({ ...(from && { from }), ...(to && { to }), ...(user && { user }) }).toString(),
    newest = s.events[0]?.seq;
  const [loaded, setLoaded] = useState<{ query: string; newest?: number; page: EventsPage }>(),
    [error, setError] = useState("");
  useEffect(() => {
    setError("");
    if (!query) return;
    let isCurrent = true;
    request<EventsPage>(`events?${query}`)
      .then((page) => isCurrent && setLoaded({ query, newest, page }))
      .catch((e: Error) => isCurrent && setError(e.message));
    return () => {
      isCurrent = false;
    };
  }, [query, newest]);

  // Отобранный список до нового ответа остаётся на экране, а список за всё время сразу берём свежий.
  const isLoaded = loaded?.query === query && (query !== "" || loaded.newest === newest),
    recent = query ? null : { events: s.events, total: s.events_total },
    page = isLoaded ? loaded.page : recent;
  const shownQuery = useRef(query);
  shownQuery.current = query;
  const loadMore = async () => {
    if (!page) return;
    const next = await request<EventsPage>(`events?${query}&before=${page.events.at(-1)!.seq}`);
    // Пока ждали, дни могли сменить: чужой ответ не нужен.
    if (shownQuery.current === query)
      setLoaded({ query, newest, page: { ...next, events: [...page.events, ...next.events] } });
  };
  return { page, error, loadMore };
}
