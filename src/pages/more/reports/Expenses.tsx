import type { Expense, reportOn } from "../../../../shared/report";
import { t } from "../../../i18n";
import { zl } from "../../../lib/format";
import { fromReport, links } from "../../../lib/links";
import { kindName } from "../../../lib/stock";
import { Bars } from "./Bars";

/** Название строки и список, где эти траты видны по одной. У комиссии и доставки своего списка нет. */
function describe(what: Expense): { name: string; href?: string } {
  switch (what) {
    case "ads":
      return { name: t("report.ads"), href: links.ads };
    case "fee":
    case "shipping":
      return { name: t(`report.${what}`) };
    default:
      return { name: kindName(what), href: links.purchases(what) };
  }
}

type Props = { expenses: ReturnType<typeof reportOn>["expenses"]; period: string };
/** На что потрачено. */
export const Expenses = ({ expenses, period }: Props) => (
  <Bars
    items={expenses.map(({ what, sum }) => {
      const { name, href } = describe(what);
      return { key: what, name, value: zl(sum), size: sum, href: href && fromReport(href, period, period) };
    })}
  />
);
