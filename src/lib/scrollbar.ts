// Полоса прокрутки родная, браузерная. Здесь решается только, когда её видно: пока прокручивают или мышь у правого края.
// Вид и плавность в style.css, блок «Полоса прокрутки».
const HIDE_AFTER_MS = 1000;
const EDGE_PX = 24;
/** Те же элементы, что в style.css. */
const AREAS = "html, .scroll-area";

const timers = new WeakMap<Element, number>();
let atEdge: Element | null = null;

function hideLater(area: Element) {
  clearTimeout(timers.get(area));
  timers.set(
    area,
    window.setTimeout(() => {
      if (area !== atEdge) area.removeAttribute("data-scrollbar");
    }, HIDE_AFTER_MS),
  );
}
function show(area: Element) {
  area.setAttribute("data-scrollbar", "");
  hideLater(area);
}

/** Область прокрутки, у правого края которой стоит мышь. */
function areaAtEdge(e: PointerEvent): Element | null {
  const area = e.target instanceof Element ? e.target.closest(AREAS) : null;
  if (!area) return null;
  const right = area === document.documentElement ? window.innerWidth : area.getBoundingClientRect().right;
  return right - e.clientX <= EDGE_PX ? area : null;
}
function moveEdge(next: Element | null) {
  if (next === atEdge) return;
  const left = atEdge;
  atEdge = next;
  if (left) hideLater(left);
  if (next) show(next);
}

export function watchScrollbars() {
  // На телефоне полоса системная и прячется сама.
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  // capture: событие scroll у окон не всплывает.
  document.addEventListener(
    "scroll",
    (e) => {
      const area = e.target === document ? document.documentElement : e.target;
      if (area instanceof Element && area.matches(AREAS)) show(area);
    },
    { capture: true, passive: true },
  );
  document.addEventListener("pointermove", (e) => moveEdge(areaAtEdge(e)), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => moveEdge(null));
}
