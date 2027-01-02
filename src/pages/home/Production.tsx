import { CalendarClock, Plus } from "lucide-react";
import { openPlans, planState } from "../../../shared/production";
import type { ProductionPlan } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today } from "../../lib/format";
import { blockColor } from "../../lib/icons";
import { links, NEW_PLAN } from "../../lib/links";
import { dueColor, dueText } from "../../lib/production";
import { Card, Muted, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";

/** Столько строк помещается по высоте соседних блоков. Если планов больше, последнее место занимает «И ещё». */
const PLACES = 3;

/** Ближайшие планы. Весь блок ведёт в раздел, а запись открывает саму себя. */
export function Production({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const plans = openPlans(s.production_plans, today()),
    shown = plans.length > PLACES ? plans.slice(0, PLACES - 1) : plans,
    hidden = plans.length - shown.length;
  return (
    <Card className={`group relative flex min-w-0 flex-col transition hover:border-muted ${className}`}>
      <Title icon={CalendarClock} color={blockColor.production} right={<LinkArrow />}>
        {/* Ссылка растянута на весь блок. Ссылки записей лежат поверх неё. */}
        <a href={links.production} className="after:absolute after:inset-0 after:rounded-3xl">
          {t("more.production")}
        </a>
      </Title>
      {plans.length > 0 ? (
        <ul className="@container mt-1 grid grow auto-rows-fr *:border-line *:not-first:border-t">
          {shown.map((p) => (
            <PlanItem key={p.id} plan={p} />
          ))}
          {hidden > 0 && (
            <li className="grid content-center py-1.5 lg:py-0.5">
              <Muted>{t("home.lowMore", { n: hidden })}</Muted>
            </li>
          )}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3">
          <Muted>{t("make.none")}</Muted>
          <a
            href={links.productionPlan(NEW_PLAN)}
            className="relative -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-accent hover:bg-tint"
          >
            <Plus aria-hidden className="size-4" />
            {t("add")}
          </a>
        </div>
      )}
    </Card>
  );
}

/** Событие, срок и какой ковёр. В узком блоке срок стоит под событием, в широком справа от него. */
function PlanItem({ plan }: { plan: ProductionPlan }) {
  const now = today(),
    color = dueColor[planState(plan, now)];
  return (
    <li className="grid min-w-0">
      <a
        href={links.productionPlan(plan.id)}
        title={[plan.title, plan.comment].filter(Boolean).join(": ")}
        className="relative grid min-w-0 grid-cols-[auto_minmax(0,1fr)] content-center gap-x-2 py-1.5 *:leading-tight hover:text-accent lg:py-0.5 @min-[18rem]:grid-cols-[minmax(0,1fr)_auto]"
      >
        <span className="col-span-2 truncate text-sm font-medium @min-[18rem]:col-span-1">{plan.title}</span>
        <span className={`text-xs font-semibold whitespace-nowrap @min-[18rem]:self-center ${color}`}>
          {dueText(plan.due, now)}
        </span>
        <span className="truncate text-xs text-muted @min-[18rem]:col-span-2">{plan.comment || t("make.noRug")}</span>
      </a>
    </li>
  );
}
