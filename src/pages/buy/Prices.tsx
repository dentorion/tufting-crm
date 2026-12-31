import { ChartLine, ChevronDown, Table } from "lucide-react";
import { useId, useState } from "react";
import { PRICED_BRAND, type PricedKind, priceHistory, type PriceLine } from "../../../shared/prices";
import type { Purchase } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { boughtAmount, day, zl } from "../../lib/format";
import { Button, Muted } from "../../ui";
import { LineKey, PriceChart } from "./PriceChart";

/** Цвета проверены на различимость при дальтонизме. Если товаров станет больше, остальные серые. */
const COLORS = ["var(--color-chart-1)", "var(--color-chart-2)", "var(--color-chart-3)"];

type Props = {
  /** Закупки выбранного периода, все, а не только показанные в списке. */
  purchases: Purchase[];
  period: string;
  kind: PricedKind;
};
/** Свёрнутый блок с диаграммой цен одного вида. */
export function Prices({ purchases, period, kind }: Props) {
  const [open, setOpen] = useState(false),
    id = useId();
  return (
    <section className="mb-4 rounded-2xl border border-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 text-left font-medium transition hover:text-accent"
      >
        <ChartLine aria-hidden className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          {kind === "yarn" ? t("prices.titleOf", { brand: PRICED_BRAND }) : t("prices.title")}
        </span>
        <ChevronDown aria-hidden className={`size-5 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      <div id={id} hidden={!open} className="border-t border-line p-4">
        {open && <KindPrices purchases={purchases} period={period} kind={kind} />}
      </div>
    </section>
  );
}

/** Сами цены: диаграмма или таблица и показатели. Покупка одна: сравнивать не с чем, хватит показателей. */
export function KindPrices({ purchases, period, kind }: Props) {
  const { s } = useApp();
  const [asTable, setAsTable] = useState(false);
  const lines = priceHistory(purchases, s, kind);
  // Цвет закреплён за товаром по всем закупкам: от выбора периода он не меняется.
  const names = priceHistory(s.purchases, s, kind).map((l) => l.name),
    colorOf = (name: string) => COLORS[names.indexOf(name)] ?? "var(--color-muted)";
  const nameOf = (l: PriceLine) => (kind === "yarn" ? l.name : t(`kind.${kind}`));
  /** Марки клея на одной линии, поэтому подсказка называет, какой покупали. */
  const brandsOn = (date: string) =>
    kind === "glue"
      ? s.materials
          .filter(
            (m) =>
              m.kind === kind &&
              s.purchases.some((p) => p.bought_on === date && p.items.some((i) => i.material_id === m.id)),
          )
          .map((m) => m.name)
      : [];
  const isSingle = new Set(lines.flatMap((l) => l.points.map((p) => p.date))).size < 2;
  if (!lines.length)
    return <Muted>{t(kind === "yarn" ? "prices.noneOf" : "prices.none", { period, brand: PRICED_BRAND })}</Muted>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Muted>{t("prices.hint", { u: t(`prices.per.${kind}`) })}</Muted>
        {!isSingle && (
          <Button icon={asTable ? ChartLine : Table} onClick={() => setAsTable(!asTable)}>
            {t(asTable ? "prices.asChart" : "prices.asTable")}
          </Button>
        )}
      </div>
      {isSingle ? null : asTable ? (
        <PriceTable kind={kind} lines={lines} nameOf={nameOf} />
      ) : (
        <PriceChart kind={kind} lines={lines} colorOf={colorOf} brandsOn={brandsOn} />
      )}
      <ul className="space-y-3">
        {lines.map((l) => (
          <Summary key={l.name} line={l} name={nameOf(l)} color={kind === "yarn" ? colorOf(l.name) : undefined} />
        ))}
      </ul>
    </div>
  );
}

const changeText = (change: number) =>
  change ? t(change < 0 ? "prices.below" : "prices.above", { n: Math.abs(change) }) : t("prices.same");

/** Показатели линии. color: у пряжи линий несколько, и строка служит легендой. Здесь последняя цена, как она отличается от средней и в каких пределах менялась. */
function Summary({ line, name, color }: { line: PriceLine; name: string; color?: string }) {
  const { last, average, min, max, change } = line;
  return (
    <li>
      <div className="flex flex-wrap items-center gap-x-2">
        {color && <LineKey color={color} />}
        <span className="font-semibold">{name}</span>
        <span className="font-bold">{zl(last.price)}</span>
        <span className="text-sm text-muted">
          {[day(last.date), change !== null && min.price !== max.price && changeText(change)]
            .filter(Boolean)
            .join(", ")}
        </span>
      </div>
      {change !== null && min.price === max.price && <Muted>{t("prices.steady")}</Muted>}
      {change !== null && min.price !== max.price && (
        <div className="flex flex-wrap gap-x-3 text-sm text-muted *:whitespace-nowrap">
          <span>{t("prices.average", { p: zl(average) })}</span>
          <span>{t("prices.min", { p: zl(min.price), d: day(min.date) })}</span>
          <span>{t("prices.max", { p: zl(max.price), d: day(max.date) })}</span>
        </div>
      )}
    </li>
  );
}

/** Те же точки числами, новые сверху. */
function PriceTable({
  kind,
  lines,
  nameOf,
}: {
  kind: PricedKind;
  lines: PriceLine[];
  nameOf: (l: PriceLine) => string;
}) {
  const dates = [...new Set(lines.flatMap((m) => m.points.map((p) => p.date)))].sort().reverse();
  return (
    <div className="scroll-area max-h-96 overflow-y-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted">
          <tr>
            <th className="py-2 pr-2 last:pr-0 font-normal">{t("f.date")}</th>
            {lines.map((m) => (
              <th key={m.name} className="py-2 pr-2 last:pr-0 font-normal">
                {nameOf(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dates.map((d) => (
            <tr key={d} className="border-t border-line align-top">
              <td className="py-2 pr-2 last:pr-0">{day(d)}</td>
              {lines.map((m) => {
                const p = m.points.find((x) => x.date === d);
                return (
                  <td key={m.name} className="py-2 pr-2 last:pr-0">
                    {p && (
                      <>
                        <span className="whitespace-nowrap font-semibold">{zl(p.price)}</span>{" "}
                        <span className="whitespace-nowrap text-muted">{boughtAmount(kind, p.amount)}</span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
