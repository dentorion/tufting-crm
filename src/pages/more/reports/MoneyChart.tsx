import { useState } from "react";
import { GROSZ_PER_ZLOTY } from "../../../../shared/domain";
import { lang, t } from "../../../i18n";
import { priceTicks } from "../../../lib/axis";
import { zl } from "../../../lib/format";
import { fromReport, links } from "../../../lib/links";
import { periodKind, periodName, quarterNumber, yearOf } from "../../../lib/period";
import type { Part } from "../../../lib/periodSteps";

const ROMAN = ["I", "II", "III", "IV"];
const SHORT_MONTH = 3;

/** Подпись под столбиком: «дек», «IV», «2026». */
function shortName(unit: string): string {
  switch (periodKind(unit)) {
    case "month":
      return new Date(unit).toLocaleDateString(lang, { month: "short", timeZone: "UTC" }).slice(0, SHORT_MONTH);
    case "quarter":
      return ROMAN[quarterNumber(unit) - 1];
    default:
      return unit;
  }
}

const Key = ({ color, name }: { color: string; name: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className={`size-2.5 rounded-sm ${color}`} />
    {name}
  </span>
);

type Column = Part & { sales: number; spent: number };
/** Продажи рядом с тратами. Суммы выбранного столбика стоят под диаграммой: там по ним можно и перейти.
 *  report: период рапорта, к нему вернёт «Назад». */
export function MoneyChart({ parts, report }: { parts: Column[]; report: string }) {
  // Сначала открыт последний столбик с деньгами: он интереснее всего, и под диаграммой не пусто.
  const [active, setActive] = useState(() => parts.findLastIndex((x) => x.sales || x.spent));
  const ticks = priceTicks(0, Math.max(...parts.flatMap((x) => [x.sales, x.spent]))),
    top = ticks.at(-1)!,
    share = (sum: number) => `${(sum / top) * 100}%`;
  const isManyYears = periodKind(parts[0].unit) !== "year" && yearOf(parts[0].unit) !== yearOf(parts.at(-1)!.unit),
    chosen = parts[active];
  return (
    <div className="mt-4">
      <div className="mb-4 flex gap-4 text-sm text-muted">
        <Key color="bg-chart-2" name={t("report.sales")} />
        <Key color="bg-chart-1" name={t("report.spent")} />
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-[10px] leading-tight text-muted sm:text-xs">
        <div aria-hidden className="relative w-8 text-right sm:w-10">
          {ticks.map((sum) => (
            <span key={sum} className="absolute right-0 translate-y-1/2" style={{ bottom: share(sum) }}>
              {(sum / GROSZ_PER_ZLOTY).toLocaleString(lang)}
            </span>
          ))}
        </div>
        <div className="relative h-44 sm:h-56">
          {ticks.map((sum) => (
            <div key={sum} className="absolute inset-x-0 border-t border-line" style={{ bottom: share(sum) }} />
          ))}
          <div className="absolute inset-0 flex">
            {parts.map((x, i) => (
              <button
                key={x.unit}
                type="button"
                aria-pressed={i === active}
                aria-label={t("report.column", {
                  period: periodName(x.period),
                  sales: zl(x.sales),
                  spent: zl(x.spent),
                })}
                onClick={() => setActive(i)}
                onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 rounded-t-lg px-0.5 aria-pressed:bg-ink/10"
              >
                <Bar className="bg-chart-2" height={share(x.sales)} />
                <Bar className="bg-chart-1" height={share(x.spent)} />
              </button>
            ))}
          </div>
        </div>
        <div />
        <div aria-hidden className="mt-1.5 flex">
          {parts.map((x, i) => (
            <span key={x.unit} className="min-w-0 flex-1 whitespace-nowrap text-center">
              {shortName(x.unit)}
              {/* Год подписан там, где начинается: под каждым столбиком он не помещается. */}
              {isManyYears && (i === 0 || yearOf(x.unit) !== yearOf(parts[i - 1].unit)) && (
                <span className="block font-semibold">{yearOf(x.unit)}</span>
              )}
            </span>
          ))}
        </div>
      </div>
      <div
        aria-live="polite"
        className="mt-3 flex flex-wrap items-center gap-x-6 rounded-2xl bg-raised px-3 py-1.5 text-sm"
      >
        <a
          href={links.report(chosen.period)}
          className="basis-full py-2 font-semibold text-accent underline underline-offset-4 @half:basis-auto"
        >
          {periodName(chosen.period)}
        </a>
        <span className="py-2">
          {t("report.sales")}:{" "}
          {chosen.sales ? (
            <a
              href={fromReport(links.rugs("sold"), chosen.period, report)}
              className="whitespace-nowrap font-bold text-accent underline underline-offset-4"
            >
              {zl(chosen.sales)}
            </a>
          ) : (
            <b className="whitespace-nowrap">{zl(0)}</b>
          )}
        </span>
        <span className="py-2">
          {t("report.spent")}: <b className="whitespace-nowrap">{zl(chosen.spent)}</b>
        </span>
      </div>
    </div>
  );
}

const Bar = ({ className, height }: { className: string; height: string }) => (
  <span className={`w-full max-w-5 rounded-t-[3px] ${className}`} style={{ height }} />
);
