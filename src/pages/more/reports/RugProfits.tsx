import { ChevronRight, HandCoins } from "lucide-react";
import type { profitsOn } from "../../../../shared/profit";
import { t } from "../../../i18n";
import { aboutZl } from "../../../lib/format";
import { fromReport, links } from "../../../lib/links";
import { Card, Muted, Title } from "../../../ui";
import { Cell } from "./Cell";

type Profits = ReturnType<typeof profitsOn>;

/** «Прибыль по коврам»: сколько осталось с проданных, у которых известен расход. */
export function RugProfits({ profits, period }: { profits: Profits; period: string }) {
  const { sold, count, total, average, isApprox, best, worst } = profits,
    soldList = fromReport(links.rugs("sold"), period, period);
  return (
    <Card>
      <Title icon={HandCoins}>{t("profit.report")}</Title>
      {count === 0 ? (
        <>
          <Muted>{t("profit.none")}</Muted>
          <SoldLink href={soldList} text={t("profit.openSold", { n: sold })} />
        </>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 @max-[20rem]:grid-cols-1">
            <Cell label={t("profit.sum")} value={<Total gr={total} isApprox={isApprox} />} />
            <Cell label={t("profit.average")} value={<Total gr={average!} isApprox={isApprox} />} />
          </div>
          <SoldLink href={soldList} text={t("profit.counted", { n: count, all: sold })} />
          <div className="grid gap-x-8 @half:grid-cols-2">
            <Edge title={t("profit.best")} rugs={best} period={period} />
            <Edge title={t("profit.worst")} rugs={worst} period={period} />
          </div>
        </>
      )}
    </Card>
  );
}

const Total = ({ gr, isApprox }: { gr: number; isApprox: boolean }) => (
  <span className={`text-xl ${gr < 0 ? "text-danger" : ""}`}>{aboutZl(gr, isApprox)}</span>
);

const SoldLink = ({ href, text }: { href: string; text: string }) => (
  <a href={href} className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4">
    {text}
  </a>
);

type EdgeProps = { title: string; rugs: Profits["best"]; period: string };
function Edge({ title, rugs, period }: EdgeProps) {
  if (!rugs.length) return null;
  return (
    <div className="mt-2">
      <Muted>{title}</Muted>
      <ul>
        {rugs.map(({ rug, total, isApprox }) => (
          <li key={rug.id}>
            <a
              href={fromReport(links.rugs("sold", rug.id), period, period)}
              className="-mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-raised"
            >
              <span className="min-w-0 flex-1 break-words">{rug.name}</span>
              <span className={`whitespace-nowrap font-bold ${total < 0 ? "text-danger" : ""}`}>
                {aboutZl(total, isApprox)}
              </span>
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
