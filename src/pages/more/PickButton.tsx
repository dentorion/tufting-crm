import type { ReactNode } from "react";

/** Крупный вариант в «Ещё»: нажатие сразу выбирает. */
type PickButtonProps = { chosen: boolean; className: string; onClick: () => void; children: ReactNode };
export const PickButton = ({ chosen, className, onClick, children }: PickButtonProps) => (
  <button
    type="button"
    aria-pressed={chosen}
    onClick={onClick}
    className={`flex min-h-14 flex-1 rounded-2xl border border-line bg-raised text-sm transition hover:border-muted active:scale-[.98] aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:font-semibold aria-pressed:text-accent ${className}`}
  >
    {children}
  </button>
);
