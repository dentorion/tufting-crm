import { ChartLine, Package, Ruler } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Kind } from "../../../../shared/domain";
import { type Choice, type Flow, materialFlows, perRug, yarnFlows } from "../../../../shared/materials";
import { averagePrice, isPriced, modelPrice, percentChange, type PricedKind } from "../../../../shared/prices";
import { sumOf } from "../../../../shared/sum";
import { modelTitle } from "../../../../shared/yarn";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { boughtAmount, pieces, qty, today, usedQty, weight, zl } from "../../../lib/format";
import { fromReport, links } from "../../../lib/links";
import { daysOf, isInPeriod, periodName } from "../../../lib/period";
import { previousOf } from "../../../lib/periodSteps";
import { kindName, writeOffDay } from "../../../lib/stock";
import { Card, Chips, KindIcon, Muted, NotCounted, Title } from "../../../ui";
import { KindPrices } from "../../buy/Prices";
import { Cell } from "./Cell";
import { Fold } from "./Fold";

/** Записи одного периода. */
const choiceOf = (period: string): Choice => ({ isIn: (day) => isInPeriod(day, period), dayOf: writeOffDay });

/** Закупки и расход материалов, их цены и сколько в среднем ушло на ковёр. */
export function MaterialReport({ period }: { period: string }) {
  const { s } = useApp();
  const flows = materialFlows(s, choiceOf(period)),
    priced = flows
      .filter((x) => x.bought.total > 0)
      .map((x) => x.kind)
      .filter(isPriced);
  return (
    <>
      <Card>
        <Title icon={Package}>{t("mat.title")}</Title>
        {flows.length ? (
          <Flows flows={flows} period={period} />
        ) : (
          <div className="mt-3">
            <Muted>{t("mat.empty")}</Muted>
          </div>
        )}
      </Card>
      {priced.length > 0 && <PriceChanges kinds={priced} period={period} />}
      <PerRug period={period} />
    </>
  );
}

/** Название и три числа. На телефоне в ряд только два числа, название и цена на всю ширину. */
const ROW = "grid grid-cols-2 gap-x-3 gap-y-2 @half:grid-cols-[1.2fr_1fr_1fr_1fr]";
const WIDE = "col-span-2 @half:col-span-1";

function Flows({ flows, period }: { flows: (Flow & { kind: Kind })[]; period: string }) {
  const { s } = useApp();
  const previous = previousOf(period, today()),
    models = yarnFlows(s, choiceOf(period));
  const change = (priceIn: (which: string) => number | null) =>
    previous ? percentChange(priceIn(period), priceIn(previous.period)) : undefined;
  const total = (of: (x: Flow) => number) => {
    const sum = sumOf(flows, of);
    return sum ? zl(sum) : "—";
  };
  return (
    <>
      <ul className="mt-2 divide-y divide-line">
        {flows.map(({ kind, ...flow }) => {
          const priceIn = (which: string) => averagePrice(s, kind, daysOf(which));
          return (
            <li key={kind} className="py-3">
              <div className={ROW}>
                <h3 className={`flex items-center gap-2 font-semibold ${WIDE}`}>
                  <KindIcon kind={kind} className="size-5" />
                  {kindName(kind)}
                </h3>
                <Numbers
                  kind={kind}
                  flow={flow}
                  boughtHref={fromReport(links.purchases(kind), period, period, "materials")}
                  usedHref={fromReport(links.writeOffsOf(kind), period, period, "materials")}
                  price={priceIn(period)}
                  change={change(priceIn)}
                />
              </div>
              {kind === "yarn" && models.length > 1 && (
                <Fold label={t("mat.models", { n: models.length })}>
                  <ul className="divide-y divide-line rounded-2xl bg-raised px-3">
                    {models.map(({ yarn, ...x }) => {
                      const priceIn = (which: string) => modelPrice(s, yarn, daysOf(which));
                      return (
                        <li key={yarn.id} className={`py-3 ${ROW}`}>
                          <h4 className={`break-words font-medium ${WIDE}`}>{modelTitle(yarn)}</h4>
                          <Numbers kind="yarn" flow={x} price={priceIn(period)} change={change(priceIn)} />
                        </li>
                      );
                    })}
                  </ul>
                </Fold>
              )}
            </li>
          );
        })}
        <li className={`py-3 font-semibold ${ROW}`}>
          <span className={WIDE}>{t("mat.total")}</span>
          <Cell label={t("mat.bought")} value={total((x) => x.bought.total)} />
          <Cell label={t("mat.used")} value={total((x) => x.used.cost)} />
        </li>
      </ul>
      {previous && <Muted>{t("mat.comparedTo", { period: periodName(previous.period) })}</Muted>}
    </>
  );
}

/** Пряжу покупают мотками, а тратят граммами, поэтому у купленной видно и то и другое. */
const boughtText = (kind: Kind, { units, amount }: Flow["bought"]) =>
  kind === "yarn" ? `${pieces(units)} · ${weight(amount)}` : boughtAmount(kind, amount);

type NumbersProps = {
  kind: Kind;
  flow: Flow;
  price: number | null;
  /** Проценты к прошлому периоду. null: в нём не покупали. undefined: прошлого периода нет. */
  change: number | null | undefined;
  boughtHref?: string;
  usedHref?: string;
};
function Numbers({ kind, flow: { bought, used }, price, change, boughtHref, usedHref }: NumbersProps) {
  return (
    <>
      <Cell
        label={t("mat.bought")}
        value={bought.units || bought.total ? zl(bought.total) : "—"}
        note={bought.units > 0 && boughtText(kind, bought)}
        href={bought.units || bought.total ? boughtHref : undefined}
      />
      <Cell
        label={t("mat.used")}
        value={used.amount ? usedQty(kind, used.amount) : "—"}
        note={used.amount > 0 && zl(used.cost)}
        href={used.amount ? usedHref : undefined}
      />
      {/* Инструменты все разные: средняя цена ножниц и рамы ни о чём не говорит. */}
      {kind !== "tool" && (
        <Cell
          label={t("mat.price", { u: t(`prices.per.${kind}`) })}
          value={price === null ? "—" : zl(Math.round(price))}
          className={WIDE}
          note={price !== null && change !== undefined && changeText(change)}
        />
      )}
    </>
  );
}
const changeText = (change: number | null) => {
  if (change === null) return t("mat.noCompare");
  return change ? t(change > 0 ? "mat.dearer" : "mat.cheaper", { n: Math.abs(change) }) : t("mat.same");
};

/** Диаграмма цен из «Закупок» за период рапорта. */
function PriceChanges({ kinds, period }: { kinds: PricedKind[]; period: string }) {
  const { s } = useApp();
  const [chosen, setChosen] = useState<PricedKind>(kinds[0]),
    // В другом периоде выбранного материала может не быть.
    kind = kinds.includes(chosen) ? chosen : kinds[0];
  return (
    <Card>
      <Title icon={ChartLine}>{t("prices.title")}</Title>
      <div className="mt-4 space-y-4">
        {kinds.length > 1 && (
          <Chips
            label={t("f.material")}
            value={kind}
            onChange={setChosen}
            items={kinds.map((k) => [k, kindName(k), <KindIcon kind={k} />])}
          />
        )}
        <KindPrices
          key={kind}
          kind={kind}
          period={periodName(period)}
          purchases={s.purchases.filter((p) => isInPeriod(p.bought_on, period))}
        />
      </div>
    </Card>
  );
}

/** Средний расход на ковёр рядом с нормой. */
function PerRug({ period }: { period: string }) {
  const { s } = useApp();
  const finishedIn = (which: string) =>
    perRug(s, choiceOf(which), (rug) => rug.finished_at && today(new Date(rug.finished_at)));
  const found = finishedIn(period);
  const normOf = (kind: Kind) => s.rug_norms.find((n) => n.id === kind)?.qty;
  return (
    <Card>
      <Title icon={Ruler}>{t("mat.perRug")}</Title>
      <div className="mt-3 space-y-4">
        {found ? (
          <>
            <Muted>{t("mat.rugs", { n: found.rugs, q: qty("canvas", found.area) })}</Muted>
            <Averages
              items={found.onRug}
              note={(kind) => {
                const norm = normOf(kind);
                return norm === undefined ? <NotCounted href={links.norms} /> : usedQty(kind, norm);
              }}
            />
            {found.onCanvas.length > 0 && (
              <section className="space-y-3 border-t border-line pt-4">
                <h3 className="font-semibold">{t("mat.perCanvas")}</h3>
                <Averages items={found.onCanvas} />
                <Muted>{t("mat.perCanvasHint", { n: found.canvases })}</Muted>
              </section>
            )}
          </>
        ) : (
          <Muted>{t(finishedIn("") ? "mat.perRugNoneIn" : "mat.perRugNone")}</Muted>
        )}
      </div>
    </Card>
  );
}

type AveragesProps = {
  items: { kind: Kind; amount: number | null; cost: number }[];
  /** Норма из «Расхода на ковёр». */
  note?: (kind: Kind) => ReactNode;
};
const Averages = ({ items, note }: AveragesProps) => (
  <ul className="grid grid-cols-2 gap-3 @half:grid-cols-3">
    {items.map(({ kind, amount, cost }) => (
      <li key={kind}>
        <Muted>{kindName(kind)}</Muted>
        <div className="whitespace-nowrap text-lg font-bold">
          {amount === null ? `≈ ${zl(cost)}` : usedQty(kind, amount)}
        </div>
        <Muted>{amount === null ? t("mat.byNorm") : zl(cost)}</Muted>
        {note && amount !== null && (
          <Muted>
            {t("mat.norm")} {note(kind)}
          </Muted>
        )}
      </li>
    ))}
  </ul>
);
