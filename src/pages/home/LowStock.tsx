import { TriangleAlert } from "lucide-react";
import { shortYarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { qty } from "../../lib/format";
import { blockColor } from "../../lib/icons";
import { links } from "../../lib/links";
import { type PlanLine, planLine, shelfSkeins } from "../../lib/stock";
import { KindIcon, Muted, SkeinRow, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Три колонки, две строки. Остальное видно в плане закупки, куда ведёт блок: последнее место тогда занимает «И ещё». */
const COLUMNS = 3;
const PLACES = COLUMNS * 2;
/** Линии между местами: слева от второй и третьей колонки, сверху у второй строки. Между рамой и планами тесно, поля там меньше. */
const CELL = "border-line px-1 py-1.5 sm:px-2 lg:max-xl:px-1 not-nth-[3n+1]:border-l nth-[n+4]:border-t";

/** Что пора заказать. Контур появляется, только когда есть что заказать. */
export function LowStock({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const low = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  const shown = low.length > PLACES ? low.slice(0, PLACES - 1) : low,
    hidden = low.length - shown.length,
    // Во второй строке пустые места тоже рисуем, иначе линии обрывались бы.
    empty = low.length > COLUMNS ? Math.max(0, PLACES - low.length) : 0;
  return (
    <LinkCard href={links.plan} accent={low.length > 0} className={className}>
      <Title icon={TriangleAlert} tone={low.length ? "accent" : undefined} color={blockColor.low} right={<LinkArrow />}>
        {t("home.low")}
      </Title>
      {low.length > 0 ? (
        // Блок бывает выше своих строк: он одной высоты с рамой. Тогда место делится между ними поровну.
        <div className="-mx-1 mt-1 grid sm:-mx-2 lg:max-xl:-mx-3 grow auto-rows-fr grid-cols-3">
          {shown.map((l) => (
            <LowItem key={l.rule.id} line={l} />
          ))}
          {hidden > 0 && (
            <div className={`flex items-center justify-center ${CELL}`}>
              <Muted>{t("home.lowMore", { n: hidden })}</Muted>
            </div>
          )}
          {Array.from({ length: empty }, (_, i) => (
            <div key={i} className={CELL} />
          ))}
        </div>
      ) : (
        <div className="pt-4">
          <Muted>{t(s.minimums.length ? "home.lowNone" : "home.lowUnset")}</Muted>
        </div>
      )}
    </LinkCard>
  );
}

/** Название, под ним остаток. Строки начинаются на одной линии, а вместе стоят посередине своего места. */
function LowItem({ line: { kind, name, yarn, have } }: { line: PlanLine }) {
  const { s } = useApp();
  return (
    <div className={`@container grid min-w-0 content-center ${CELL}`}>
      <div className="mx-auto flex w-fit max-w-full min-w-0 flex-col gap-0.5">
        <span
          title={name}
          className="text-[0.6875rem] leading-tight font-medium tracking-tight @min-[6rem]:text-xs @min-[6rem]:tracking-normal @min-[8.5rem]:text-sm"
        >
          <span aria-hidden className="line-clamp-2 wrap-break-word hyphens-auto">
            {yarn ? shortYarnName(yarn) : name}
          </span>
          <span className="sr-only">{name}</span>
        </span>
        {yarn ? (
          <SkeinRow
            inline
            yarn={yarn}
            skeins={shelfSkeins(s, yarn.id)}
            className="flex flex-wrap items-center gap-x-0.5 gap-y-0.5 @min-[6rem]:gap-x-1 *:gap-0.5 [--caption:0.6875rem] @min-[8.5rem]:gap-x-2 @min-[8.5rem]:[--caption:0.75rem]"
          />
        ) : (
          <span className="flex items-center gap-1 text-xs leading-tight font-bold text-accent @min-[8.5rem]:text-sm">
            <KindIcon kind={kind} className="size-4" />
            {qty(kind, have)}
          </span>
        )}
      </div>
    </div>
  );
}
