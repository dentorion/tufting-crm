import { Ellipsis, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type MenuItem = { icon: LucideIcon; label: string; danger?: boolean; onClick: () => void };

const SCREEN_GAP = 8;
/** Раскрытое меню целиком на экране: не влезло вниз, открывается вверх, вышло за край, сдвигается. */
function fitToScreen(list: HTMLDivElement | null) {
  if (!list) return;
  const { left, right, bottom } = list.getBoundingClientRect();
  // На телефоне низ экрана занят меню приложения, на компьютере оно слева.
  const navTop = document.querySelector("nav")?.getBoundingClientRect().top ?? 0;
  const floor = navTop > window.innerHeight / 2 ? navTop : window.innerHeight;
  if (bottom > floor - SCREEN_GAP) list.classList.add("bottom-full", "top-auto!", "mb-1");
  const width = document.documentElement.clientWidth;
  const shift = Math.max(SCREEN_GAP - left, 0) || Math.min(width - SCREEN_GAP - right, 0);
  if (shift) list.style.translate = `${shift}px`;
}

/** Кнопка «⋯» с редкими действиями. Отступы внутрь, чтобы высокая кнопка не раздвигала строку с названием.
 *  Закрывается выбором, нажатием мимо и клавишей Esc. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onPress = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative -my-2 -mr-2 shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-11 place-items-center rounded-xl text-muted transition hover:bg-raised hover:text-ink aria-expanded:bg-raised aria-expanded:text-ink"
      >
        <Ellipsis aria-hidden className="size-5" />
      </button>
      {open && (
        <div
          ref={fitToScreen}
          className="absolute right-0 top-full z-20 mt-1 w-max max-w-[80vw] rounded-2xl border border-line bg-raised p-1.5 shadow-xl shadow-black/40"
        >
          {items.map(({ icon: Icon, label: text, danger, onClick }) => (
            <button
              key={text}
              type="button"
              onClick={() => {
                setOpen(false);
                onClick();
              }}
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-surface ${danger ? "text-danger" : ""}`}
            >
              <Icon aria-hidden className="size-[18px] shrink-0" />
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
