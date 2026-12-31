import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

type CellProps = { label: string; value: ReactNode; note?: ReactNode; href?: string; className?: string };
/** Подпись, число и пояснение под ним. href: где это число видно по записям. */
export function Cell({ label, value, note, href, className }: CellProps) {
  const content = (
    <>
      <span className="block text-xs font-normal text-muted">{label}</span>
      <span className="flex items-center gap-1 whitespace-nowrap font-bold">
        {value}
        {href && <ChevronRight aria-hidden className="size-4 text-muted" />}
      </span>
      {note && <span className="block text-sm font-normal text-muted">{note}</span>}
    </>
  );
  return href ? (
    <a href={href} className="-mx-2 -my-1 rounded-xl px-2 py-1 hover:bg-raised">
      {content}
    </a>
  ) : (
    <div className={className}>{content}</div>
  );
}
