import { ArrowRight, Calculator, History, Spool, TrendingUp, TriangleAlert } from "lucide-react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { eventText } from "../../lib/events";
import { dateTime, day, qty, today, zl } from "../../lib/format";
import { eventIcon, kindIcon } from "../../lib/icons";
import { type PlanLine, planLine } from "../../lib/stock";
import { Card, IconTile, Money, Muted, Row, Title } from "../../ui";
import { FrameCards } from "./FrameCards";
import { RugStages } from "./RugStages";
import { sample } from "./sample";
import { YarnStock } from "./YarnStock";

const RECENT_EVENTS = 5;
const RECENT_SALES = 5;
/** Остальное видно в плане закупки, куда ведёт блок. */
const LOW_SHOWN = 3;

export function Home() {
  const { s } = useApp();
  const sold = s.rugs.filter((r) => r.stage === "sold").sort((a, b) => b.sold_on!.localeCompare(a.sold_on!));
  const low = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  // На компьютере верхняя строка: рамы, цена пряжи, «Заканчивается».
  // На телефоне цена пряжи остаётся ниже, поэтому порядок в строке задаёт order.
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-6">
      <div className="lg:-order-3 lg:col-span-2">
        <FrameCards />
      </div>
      <LowStock low={low} planned={s.minimums.length > 0} className="lg:-order-1 lg:col-span-2" />
      <RugStages />
      <MaterialCosts />
      <YarnPrice className="lg:-order-2 lg:col-span-2" />
      <YarnStock />
      <RecentEvents />
      <Sales sold={sold} />
    </div>
  );
}

function MaterialCosts() {
  return (
    <Card className="lg:col-span-3">
      <Title icon={Calculator}>{t("home.cost")}</Title>
      <table className="mt-3 w-full text-[13px] sm:text-sm">
        <thead>
          <tr className="text-right align-bottom text-xs text-muted">
            <th className="text-left font-normal">{t("f.material")}</th>
            <th className="pb-2 pl-2 font-normal">{t("home.costUnit")}</th>
            <th className="pb-2 pl-2 font-normal">{t("home.costCanvas")}</th>
          </tr>
        </thead>
        <tbody>
          {sample.cost.map((c) => {
            const Icon = kindIcon[c.kind];
            return (
              <tr key={c.kind} className="border-t border-line text-right">
                <th className="py-2.5 text-left font-medium">
                  <span className="flex items-center gap-2.5">
                    <Icon aria-hidden className="hidden size-4 shrink-0 text-muted sm:block" />
                    {t(`kind.${c.kind}`)}
                  </span>
                </th>
                <td className="whitespace-nowrap pl-2 text-muted">{zl(c.unit)}</td>
                <td className="whitespace-nowrap pl-2 font-semibold">{zl(c.canvas)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function YarnPrice({ className }: { className: string }) {
  const price = useApp().s.yarn_price_100g;
  return (
    <Card className={`flex flex-col ${className}`}>
      <Title icon={Spool}>{t("home.yarnPrice")}</Title>
      <div className="my-auto pt-4">
        {price === null ? (
          <div className="text-4xl font-bold text-muted/60">—</div>
        ) : (
          <Money gr={price} className="text-4xl" />
        )}
        <Muted>{t("home.per100")}</Muted>
      </div>
    </Card>
  );
}

/** Что пора заказать. planned: минимумы заданы. Контур появляется, только когда есть что заказать. */
function LowStock({ low, planned, className }: { low: PlanLine[]; planned: boolean; className: string }) {
  const hidden = low.length - LOW_SHOWN;
  return (
    <a
      href="#stock/plan"
      className={`group flex flex-col rounded-3xl border ${low.length ? "border-accent/70 hover:border-accent" : "border-line hover:border-muted"} bg-surface p-4 transition active:scale-[.98] sm:p-5 ${className}`}
    >
      <Title
        icon={TriangleAlert}
        tone={low.length ? "accent" : undefined}
        right={<ArrowRight aria-hidden className="size-5 text-muted transition group-hover:translate-x-1" />}
      >
        {t("home.low")}
      </Title>
      {low.slice(0, LOW_SHOWN).map((l) => {
        const Icon = kindIcon[l.kind];
        return (
          <Row key={l.rule.id}>
            {l.yarn ? (
              <span
                title={l.yarn.color}
                className="size-5 shrink-0 rounded-md border border-white/30"
                style={{ background: l.yarn.hex }}
              />
            ) : (
              <Icon aria-hidden className="size-5 shrink-0 text-muted" />
            )}
            <span className="min-w-0 flex-1 break-words font-medium">{l.name}</span>
            <span className="whitespace-nowrap font-bold text-accent">{qty(l.kind, l.have)}</span>
          </Row>
        );
      })}
      {!low.length && (
        <div className="my-auto pt-4">
          <Muted>{t(planned ? "home.lowNone" : "home.lowUnset")}</Muted>
        </div>
      )}
      {hidden > 0 && (
        <div className="pt-2">
          <Muted>{t("home.lowMore", { n: hidden })}</Muted>
        </div>
      )}
    </a>
  );
}

function RecentEvents() {
  const { s } = useApp();
  const recent = s.events.filter((e) => !e.undone && e.type !== "undo").slice(0, RECENT_EVENTS);
  return (
    <Card className="lg:col-span-4">
      <Title icon={History}>{t("home.recent")}</Title>
      {!s.events.length && <Muted>{t("empty")}</Muted>}
      {recent.map((e) => (
        <Row key={e.seq}>
          <IconTile icon={eventIcon(e.type)} />
          <div className="min-w-0 flex-1 font-medium">
            {eventText(e)}
            <div className="text-xs font-normal text-muted">
              {e.user} · {dateTime(e.at)}
            </div>
          </div>
        </Row>
      ))}
    </Card>
  );
}

/** Итог за месяц и последние продажи. sold: от новых к старым. */
function Sales({ sold }: { sold: Rug[] }) {
  const thisMonth = today().slice(0, "2026-12".length);
  const month = sold.filter((r) => r.sold_on!.startsWith(thisMonth));
  return (
    <Card className="lg:col-span-2">
      <Title icon={TrendingUp} tone="good">
        {t("home.sales")}
      </Title>
      <div className="mt-4 rounded-2xl bg-raised p-4">
        <Muted>{t("home.month")}</Muted>
        <Money
          gr={month.reduce((sum, r) => sum + r.sold_price!, 0)}
          className={`text-3xl ${month.length ? "text-good" : "text-muted"}`}
        />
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
    </Card>
  );
}
