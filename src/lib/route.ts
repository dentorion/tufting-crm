// Смена адреса без перехода: выбрали другой период или вид на той же странице.
const REPLACED = "routereplaced";

/** Меняет адрес, а страница остаётся на том же месте. «Назад» уводит туда, откуда пришли, а не листает выбранное. */
export function replaceRoute(href: string) {
  history.replaceState(null, "", href);
  dispatchEvent(new Event(REPLACED));
}

/** Отметка у страницы, где уже были: по ней видно, что вернулись кнопкой «Назад», а не нажали ссылку. */
const SEEN = "seen";
const markSeen = () => history.replaceState(SEEN, "");

/** onMove: перешли на другую страницу, isBack: вернулись на неё. onReplace: поменялся адрес той же.
 *  Возвращает, как перестать следить. */
export function watchRoute(onMove: (isBack: boolean) => void, onReplace: () => void): () => void {
  const onHash = () => {
    onMove(history.state === SEEN);
    markSeen();
  };
  markSeen();
  addEventListener("hashchange", onHash);
  addEventListener(REPLACED, onReplace);
  return () => {
    removeEventListener("hashchange", onHash);
    removeEventListener(REPLACED, onReplace);
  };
}
