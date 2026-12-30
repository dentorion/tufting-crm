import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "../i18n";

/** Через сколько экранов прокрутки появляется кнопка. */
const SCREENS = 1.5;

/** Круглая кнопка «Наверх». На телефоне стоит над меню, при открытом окне её нет. */
export function ToTop() {
  const [far, setFar] = useState(false);
  useEffect(() => {
    const onScroll = () => setFar(scrollY > innerHeight * SCREENS);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);
  if (!far) return null;
  const toTop = () => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  };
  return (
    <button
      type="button"
      aria-label={t("toTop")}
      title={t("toTop")}
      onClick={toTop}
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-10 grid size-12 place-items-center rounded-full border border-line bg-raised text-accent shadow-lg shadow-black/30 transition hover:border-muted active:scale-95 lg:bottom-6 lg:right-6 [html:has(.sheet[open])_&]:hidden"
    >
      <ArrowUp aria-hidden className="size-5" />
    </button>
  );
}
