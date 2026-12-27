import { TrendingUp } from "lucide-react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, today, zl } from "../../lib/format";
import { links } from "../../lib/links";
import { salesSum, soldRugs } from "../../lib/stock";
import { Money, Muted, Row, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

const RECENT_SALES = 5;

/** Итог за месяц и последние продажи. */
export function Sales() {
  const sold = soldRugs(useApp().s);
  const thisMonth = today().slice(0, "2026-12".length);
  const month = sold.filter((r) => r.sold_on!.startsWith(thisMonth));
  return (
    <LinkCard href={links.rugs("sold")} className="@half:col-span-3 @wide:col-span-2">
      <Title icon={TrendingUp} tone="good" right={<LinkArrow />}>
        {t("home.sales")}
      </Title>
      <div className="mt-4 rounded-2xl bg-raised p-4">
        <Muted>{t("home.month")}</Muted>
        <Money gr={salesSum(month)} className={`text-3xl ${month.length ? "text-good" : "text-muted"}`} />
        <Muted>{t("home.monthCount", { n: month.length })}</Muted>
      </div>
      <h3 className="mt-4 text-sm text-muted">{t("home.sold")}</h3>
      {sold.slice(0, RECENT_SALES).map((r) => (
        <Row key={r.id}>
          <div className="min-w-0 flex-1 break-words font-medium">
            {r.name}
            <div className="text-xs font-normal text-muted">{day(r.sold_on!)}</div>
          </div>
          <span className="whitespace-nowrap font-bold text-good">{zl(r.sold_price!)}</span>
        </Row>
      ))}
      {!sold.length && <div className="mt-1">{t("home.noSales")}</div>}
    </LinkCard>
  );
}
