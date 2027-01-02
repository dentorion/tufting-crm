import { TrendingUp } from "lucide-react";
import { reportOn } from "../../../shared/report";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, signedZl, today, zl } from "../../lib/format";
import { stageColor } from "../../lib/icons";
import { inPeriod, links } from "../../lib/links";
import { isInPeriod, monthOf } from "../../lib/period";
import { goneRugs } from "../../lib/stock";
import { Card, Money, Muted, Row, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";

const RECENT_SALES = 5;

/** Деньги за месяц, как в «Рапортах», и последние продажи. Заголовок, каждая сумма и каждый ковёр ведут в своё место. */
export function Sales({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const sold = goneRugs(s, "sold"),
    month = monthOf(today()),
    report = reportOn(s, (day) => isInPeriod(day, month));
  return (
    <Card className={`flex flex-col ${className}`}>
      <a href={links.rugs("sold")} className="group -m-2 rounded-2xl p-2 hover:bg-raised">
        <Title icon={TrendingUp} color={stageColor.sold} right={<LinkArrow />}>
          {t("home.sales")}
        </Title>
      </a>
      <div className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-raised">
        <a href={inPeriod(links.rugs("sold"), month)} className="block p-4 hover:brightness-110">
          <Muted>{t("home.month")}</Muted>
          <Money gr={report.sales} className={`text-3xl ${report.sales ? "text-good" : "text-muted"}`} />
          <Muted>{t("home.monthCount", { n: report.sold })}</Muted>
        </a>
        <a
          href={links.report(month)}
          className="flex flex-wrap gap-x-4 gap-y-2 px-4 py-3 *:flex-1 hover:brightness-110"
        >
          <MonthSum label={t("report.spent")} value={zl(report.spent)} />
          <MonthSum label={t("report.balance")} value={signedZl(report.balance)} />
        </a>
      </div>
      <h3 className="mt-4 text-sm text-muted">{t("home.sold")}</h3>
      {sold.slice(0, RECENT_SALES).map((r) => (
        <Row key={r.id} className="relative">
          <div className="min-w-0 flex-1 break-words font-medium">
            {/* Нажимается вся строка. */}
            <a
              href={links.rugs("sold", r.id)}
              className="outline-none! after:absolute after:-inset-x-2 after:inset-y-0 after:rounded-xl hover:after:bg-ink/5 focus-visible:after:outline-2 focus-visible:after:outline-accent"
            >
              {r.name}
            </a>
            <div className="text-xs font-normal text-muted">{day(r.sold_on!)}</div>
          </div>
          <span className="whitespace-nowrap font-bold text-good">{zl(r.sold_price!)}</span>
        </Row>
      ))}
      {!sold.length && <div className="mt-1">{t("home.noSales")}</div>}
    </Card>
  );
}

const MonthSum = ({ label, value }: { label: string; value: string }) => (
  <div>
    <Muted>{label}</Muted>
    <div className="whitespace-nowrap text-lg font-bold">{value}</div>
  </div>
);
