import { ChevronRight } from "lucide-react";

type Bar = { key: string; name: string; value: string; size: number; href?: string };
/** Строки с полосами: длина это доля от самой большой. */
export function Bars({ items }: { items: Bar[] }) {
  const longest = Math.max(...items.map((x) => x.size));
  return (
    <ul className="mt-2">
      {items.map(({ key, name, value, size, href }) => {
        const row = (
          <>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 break-words">{name}</span>
              <span className={`whitespace-nowrap font-bold ${size ? "" : "text-muted"}`}>{value}</span>
              {/* Место под стрелку есть и у строки без ссылки: числа стоят ровно. */}
              <ChevronRight aria-hidden className={`size-4 shrink-0 text-muted ${href ? "" : "invisible"}`} />
            </span>
            {size > 0 && (
              <span
                aria-hidden
                className="mt-1.5 block h-1.5 min-w-1 rounded-r-full bg-chart-1"
                style={{ width: `${(size / longest) * 100}%` }}
              />
            )}
          </>
        );
        return (
          <li key={key}>
            {href ? (
              <a href={href} className="-mx-2 block rounded-xl px-2 py-2.5 hover:bg-raised">
                {row}
              </a>
            ) : (
              <div className="py-2.5">{row}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
