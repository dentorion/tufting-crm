import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

/** Стрелка у всего, что ведёт с главной в другой раздел. Сдвигается, когда наводят на саму ссылку с классом group. */
export const LinkArrow = ({ className = "size-5" }: { className?: string }) => (
  <ArrowRight aria-hidden className={`shrink-0 text-muted transition group-hover:translate-x-1 ${className}`} />
);

type Props = {
  href: string;
  /** Цветной контур: блок требует внимания. */
  accent?: boolean;
  className?: string;
  children: ReactNode;
};
/** Блок, который целиком ведёт в другой раздел. Кнопок внутри быть не должно. */
export const LinkCard = ({ href, accent, className = "", children }: Props) => (
  <a
    href={href}
    className={`group flex flex-col rounded-3xl border ${accent ? "border-accent/70 hover:border-accent" : "border-line hover:border-muted"} bg-surface p-4 transition active:scale-[.98] sm:p-5 ${className}`}
  >
    {children}
  </a>
);
