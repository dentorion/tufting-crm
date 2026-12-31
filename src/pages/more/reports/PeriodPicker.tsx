import { ChevronLeft, ChevronRight } from "lucide-react";
import { t } from "../../../i18n";
import { today } from "../../../lib/format";
import { daysOf, type PeriodKind, periodKind, periodName, rangeOf } from "../../../lib/period";
import { neighbour, periodAt } from "../../../lib/periodSteps";
import { Button, Chips, DayRange, ErrorText } from "../../../ui";

const KINDS = ["month", "quarter", "year", "all", "range"] as const satisfies PeriodKind[];

/** first: день самой ранней записи, раньше него листать незачем. */
type Props = { period: string; first: string; onChange: (period: string) => void };
export function PeriodPicker({ period, first, onChange }: Props) {
  const kind = periodKind(period),
    { from, to } = daysOf(period);
  const previous = neighbour(period, -1),
    next = neighbour(period, 1),
    name = periodName(period);
  /** Другой вид периода берём там же, где смотрели, а не всегда сегодня. */
  const pick = (kind: PeriodKind) => {
    const lastDay = to && to < today() ? to : today();
    if (kind === "all") return onChange("");
    onChange(kind === "range" ? rangeOf(from || first, lastDay) : periodAt(kind, lastDay));
  };
  return (
    <div className="space-y-3">
      <Chips
        columns={3}
        label={t("report.period")}
        value={kind}
        onChange={pick}
        items={KINDS.map((k) => [k, t(`report.kind.${k}`)])}
      />
      {kind === "range" && (
        <>
          <DayRange from={from} to={to} onChange={(a, b) => onChange(rangeOf(a, b))} />
          <ErrorText>{from && to && from > to ? t("hist.reversed") : ""}</ErrorText>
        </>
      )}
      {kind !== "all" && (
        <div className="flex items-center justify-center gap-1 md:justify-start">
          <Button
            icon={ChevronLeft}
            className="px-3"
            aria-label={t("report.previous")}
            disabled={!previous || from <= first}
            onClick={() => previous && onChange(previous)}
          />
          <h2 aria-live="polite" className="min-w-0 px-2 text-center text-lg font-semibold">
            {name[0].toUpperCase() + name.slice(1)}
          </h2>
          <Button
            icon={ChevronRight}
            className="px-3"
            aria-label={t("report.next")}
            disabled={!next || daysOf(next).from > today()}
            onClick={() => next && onChange(next)}
          />
        </div>
      )}
    </div>
  );
}
