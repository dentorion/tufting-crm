import { type KeyboardEvent, type PointerEvent, useState } from "react";
import { GROSZ_PER_ZLOTY } from "../../../shared/domain";
import type { PricedKind, PriceLine, PricePoint } from "../../../shared/prices";
import { lang, t } from "../../i18n";
import { monthTicks, priceTicks, yearStarts } from "../../lib/axis";
import { boughtAmount, day, zl } from "../../lib/format";
import { yearOf } from "../../lib/period";

/** Уже этой доли ширины подпись года не помещается. */
const MIN_YEAR_WIDTH = 12;

/** Линия товара в легенде и подсказке. */
export const LineKey = ({ color }: { color: string }) => (
  <span aria-hidden className="inline-block h-0.5 w-4 shrink-0 rounded-full" style={{ background: color }} />
);

/** Что купили: у пряжи модель и мотки, у остального количество и сколько заплатили. */
const details = (kind: PricedKind, name: string, p: PricePoint) =>
  kind === "yarn"
    ? `${name}, ${boughtAmount(kind, p.amount)}`
    : t("prices.paid", { q: boughtAmount(kind, p.amount), p: zl(p.total) });

type Props = {
  kind: PricedKind;
  lines: PriceLine[];
  colorOf: (name: string) => string;
  /** Какие марки купили в этот день. */
  brandsOn: (date: string) => string[];
};
/** Линии цен по настоящему времени. SVG растягивается по ширине, поэтому точки и подписи лежат поверх него обычными блоками. */
export function PriceChart({ kind, lines, colorOf, brandsOn }: Props) {
  const all = lines.flatMap((l) => l.points),
    dates = [...new Set(all.map((p) => p.date))].sort(),
    [first, last] = [dates[0], dates.at(-1)!];
  /** Номер даты, для которой открыта подсказка. */
  const [active, setActive] = useState<number | null>(null);
  // Период могли поменять, пока подсказка открыта.
  const index = active === null ? null : Math.min(active, dates.length - 1),
    shown = index === null ? null : dates[index];

  const prices = all.map((p) => p.price),
    ticks = priceTicks(Math.min(...prices), Math.max(...prices)),
    [low, high] = [ticks[0], ticks.at(-1)!];
  const time = Date.parse(last) - Date.parse(first);
  /** Место на диаграмме в процентах. */
  const x = (date: string) => (time ? ((Date.parse(date) - Date.parse(first)) / time) * 100 : 50),
    y = (price: number) => ((high - price) / (high - low)) * 100;
  const newYears = yearStarts(first, last),
    /** Участки годов. Пусто, если всё внутри одного года. */
    years = newYears.length
      ? [first, ...newYears].map((d, i) => ({ year: yearOf(d), from: x(d), to: x(newYears[i] ?? last) }))
      : [];
  const months = monthTicks(first, last),
    dateLabels = years.length ? [] : months.length ? months : [...new Set([first, last])];

  const rowsAt = (date: string) =>
    lines.flatMap((l) =>
      l.points.filter((p) => p.date === date).map((p) => ({ ...p, name: l.name, details: details(kind, l.name, p) })),
    );
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect(),
      at = ((e.clientX - box.left) / box.width) * 100,
      far = (i: number) => Math.abs(x(dates[i]) - at);
    setActive(dates.reduce((best, _, i) => (far(i) < far(best) ? i : best), 0));
  };
  const move = (e: KeyboardEvent) => {
    const now = index ?? dates.length - 1;
    const to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: dates.length - 1 }[e.key];
    if (e.key === "Escape") setActive(null);
    if (to === undefined) return;
    e.preventDefault();
    setActive(Math.max(0, Math.min(dates.length - 1, to)));
  };
  const text = (date: string) =>
    [day(date), ...brandsOn(date), ...rowsAt(date).map((p) => `${zl(p.price)}, ${p.details}`)].join("; ");

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-muted">
      <div aria-hidden className="relative w-6 text-right">
        {ticks.map((p) => (
          <span key={p} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(p)}%` }}>
            {(p / GROSZ_PER_ZLOTY).toLocaleString(lang)}
          </span>
        ))}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${t("prices.title")}: ${t(`kind.${kind}`)}`}
        aria-valuemin={1}
        aria-valuemax={dates.length}
        aria-valuenow={(index ?? dates.length - 1) + 1}
        aria-valuetext={text(shown ?? last)}
        onPointerMove={pick}
        onPointerDown={pick}
        // Палец убрали, а подсказка остаётся: иначе её не успеть прочитать.
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onFocus={() => setActive((i) => i ?? dates.length - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={move}
        className="relative h-52 touch-pan-y px-2 outline-offset-8 sm:h-64"
      >
        <div className="relative h-full">
          {ticks.map((p) => (
            <div key={p} className="absolute -inset-x-2 border-t border-line" style={{ top: `${y(p)}%` }} />
          ))}
          {newYears.map((d) => (
            // Черта продолжается вниз, между подписями годов.
            <div
              key={d}
              className="absolute top-0 -bottom-6 border-l border-dashed border-muted/70"
              style={{ left: `${x(d)}%` }}
            />
          ))}
          {shown && <div className="absolute inset-y-0 border-l border-muted" style={{ left: `${x(shown)}%` }} />}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
          >
            {lines.map((m) => (
              <polyline
                key={m.name}
                points={m.points.map((p) => `${x(p.date)},${y(p.price)}`).join(" ")}
                fill="none"
                stroke={colorOf(m.name)}
                strokeWidth={2}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {lines.map((m) =>
            m.points.map((p) => (
              <span
                key={`${m.name} ${p.date}`}
                aria-hidden
                className={`absolute size-2 -translate-1/2 rounded-full ring-2 ring-surface ${p.date === shown ? "scale-150" : ""}`}
                style={{ left: `${x(p.date)}%`, top: `${y(p.price)}%`, background: colorOf(m.name) }}
              />
            )),
          )}
          {shown && (
            <Tip
              title={[day(shown), ...brandsOn(shown)].join(", ")}
              rows={rowsAt(shown)}
              colorOf={colorOf}
              left={x(shown)}
              // Подсказка встаёт там, где нет самих точек.
              below={Math.min(...rowsAt(shown).map((p) => y(p.price))) < 45}
            />
          )}
        </div>
      </div>
      <div />
      <div aria-hidden className="relative mx-2 mt-2 h-4">
        {years
          .filter((s) => s.to - s.from >= MIN_YEAR_WIDTH)
          .map((s) => (
            <span key={s.year} className="absolute -translate-x-1/2" style={{ left: `${(s.from + s.to) / 2}%` }}>
              {s.year}
            </span>
          ))}
        {dateLabels.map((d) => (
          <span
            key={d}
            className="absolute whitespace-nowrap"
            // У левого края подпись начинается от точки, у правого заканчивается на ней, поэтому за край не выходит.
            style={{ left: `${x(d)}%`, translate: `-${months.length ? Math.max(50, x(d) > 90 ? 100 : 50) : x(d)}%` }}
          >
            {months.length ? `${d.slice(5, 7)}.${d.slice(0, 4)}` : day(d)}
          </span>
        ))}
      </div>
    </div>
  );
}

type TipProps = {
  title: string;
  rows: { name: string; price: number; details: string }[];
  colorOf: Props["colorOf"];
  left: number;
  below: boolean;
};
/** Подсказка. Сдвигается на ту же долю своей ширины, на какой стоит, и поэтому не выходит за диаграмму. */
const Tip = ({ title, rows, colorOf, left, below }: TipProps) => (
  <div
    className={`pointer-events-none absolute z-10 w-max max-w-full space-y-1 rounded-xl border border-line bg-raised px-3 py-2 text-ink shadow-lg ${below ? "bottom-1" : "top-1"}`}
    style={{ left: `${left}%`, translate: `-${left}%` }}
  >
    <div className="text-muted">{title}</div>
    {rows.map((p) => (
      <div key={p.name} className="flex items-center gap-2 whitespace-nowrap">
        {rows.length > 1 && <LineKey color={colorOf(p.name)} />}
        <span className="text-sm font-bold">{zl(p.price)}</span>
        <span className="text-muted">{p.details}</span>
      </div>
    ))}
  </div>
);
