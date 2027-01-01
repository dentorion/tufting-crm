import { ChartColumn, ChevronRight, Coins, Image as ImageIcon, TrendingUp } from "lucide-react";
import type { ReactNode } from "react";
import { percentChange } from "../../../../shared/prices";
import { profitsOn } from "../../../../shared/profit";
import { reportOn } from "../../../../shared/report";
import { type Key, t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { signedZl, today, zl } from "../../../lib/format";
import { fromReport, links } from "../../../lib/links";
import { isInPeriod, periodKind, periodName } from "../../../lib/period";
import { partsOf, previousOf } from "../../../lib/periodSteps";
import { Card, Money, Muted, NotCounted, Title } from "../../../ui";
import { Expenses } from "./Expenses";
import { MoneyChart } from "./MoneyChart";
import { RugProfits } from "./RugProfits";

const CHART_TITLES: Record<"month" | "quarter" | "year", Key> = {
  month: "report.byMonth",
  quarter: "report.byQuarter",
  year: "report.byYear",
};

/** Продажи и траты за период. days: дни всех денежных записей по порядку. */
export function MoneyReport({ period, days }: { period: string; days: string[] }) {
  const { s } = useApp();
  const [first, last] = [days[0] ?? today(), days.at(-1) ?? today()];
  const reportFor = (which: string) => reportOn(s, (day) => isInPeriod(day, which)),
    report = reportFor(period);
  const parts = partsOf(period, first, last).map((x) => ({ ...x, ...reportFor(x.period) })),
    isEmpty = !report.sold && !report.spent && !report.gifted && !report.returned;
  return (
    <>
      {isEmpty ? (
        <Card>
          <Muted>{t("report.empty")}</Muted>
        </Card>
      ) : (
        <>
          <Card>
            <Title icon={Coins}>{t("report.main")}</Title>
            <div className="mt-4 grid gap-4 @half:grid-cols-3">
              <div>
                <Muted>{t("report.sales")}</Muted>
                <SumLink href={report.sold > 0 ? fromReport(links.rugs("sold"), period, period) : undefined}>
                  <Money gr={report.sales} className={`text-3xl ${report.sales ? "text-good" : "text-muted"}`} />
                </SumLink>
                <Muted>
                  <Comparison sales={report.sales} period={period} salesOf={(which) => reportFor(which).sales} />
                </Muted>
              </div>
              <div className="grid grid-cols-2 gap-3 @max-[20rem]:grid-cols-1 @half:col-span-2">
                <Sum label={t("report.spent")} value={zl(report.spent)} />
                <Sum label={t("report.balance")} value={signedZl(report.balance)} />
              </div>
            </div>
          </Card>
          {parts.some((x) => x.sales || x.spent) && (
            <Card>
              <Title icon={ChartColumn}>
                {t(CHART_TITLES[periodKind(parts[0].unit) as keyof typeof CHART_TITLES])}
              </Title>
              <MoneyChart key={period} parts={parts} report={period} />
            </Card>
          )}
          {report.sold > 0 && <RugProfits profits={profitsOn(s, (day) => isInPeriod(day, period))} period={period} />}
          <div className="grid items-start gap-4 @half:grid-cols-2">
            <Card>
              <Title icon={ImageIcon}>{t("report.rugs")}</Title>
              <div className="mt-4 flex flex-wrap gap-x-8 gap-y-4">
                <Count value={report.sold} label={t("report.sold")} />
                <Count
                  value={report.sold ? zl(Math.round(report.sales / report.sold)) : <NotCounted />}
                  label={t("report.average")}
                />
                {report.gifted > 0 && <Count value={report.gifted} label={t("report.gifted")} />}
                {report.returned > 0 && <Count value={report.returned} label={t("report.returned")} />}
              </div>
            </Card>
            {report.spent > 0 && (
              <Card>
                <Title icon={TrendingUp}>{t("report.expenses")}</Title>
                <Expenses expenses={report.expenses} period={period} />
              </Card>
            )}
          </div>
        </>
      )}
    </>
  );
}

const SumLink = ({ href, children }: { href?: string; children: ReactNode }) =>
  href ? (
    <a href={href} className="-mx-2 inline-flex items-center gap-1 rounded-xl px-2 hover:bg-raised">
      {children}
      <ChevronRight aria-hidden className="size-5 text-muted" />
    </a>
  ) : (
    children
  );

const Sum = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl bg-raised p-3">
    <Muted>{label}</Muted>
    <div className="whitespace-nowrap text-lg font-bold">{value}</div>
  </div>
);

const Count = ({ value, label }: { value: ReactNode; label: string }) => (
  <div>
    <div className="whitespace-nowrap text-2xl font-bold">{value}</div>
    <Muted>{label}</Muted>
  </div>
);

type ComparisonProps = { sales: number; period: string; salesOf: (period: string) => number };
/** На сколько процентов продажи больше или меньше, чем в прошлом таком же периоде. Там ничего не продали: сравнивать не с чем. */
function Comparison({ sales, period, salesOf }: ComparisonProps) {
  const previous = previousOf(period, today()),
    before = previous ? salesOf(previous.period) : 0;
  const percent = percentChange(sales, before);
  if (!previous || percent === null) return null;
  const change = percent > 0 ? "report.more" : percent < 0 ? "report.less" : "report.same";
  return [
    t(change, { n: Math.abs(percent), period: periodName(previous.period) }),
    previous.isPart && t("report.samePart"),
  ]
    .filter(Boolean)
    .join(" ");
}
