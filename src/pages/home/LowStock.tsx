import { TriangleAlert } from "lucide-react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { qty } from "../../lib/format";
import { blockColor } from "../../lib/icons";
import { links } from "../../lib/links";
import { planLine, shelfSkeins } from "../../lib/stock";
import { KindIcon, Muted, Row, SkeinRow, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Остальное видно в плане закупки, куда ведёт блок. Четвёртую строку показываем вместо «И ещё: 1». */
const LOW_SHOWN = 3;

/** Что пора заказать. Контур появляется, только когда есть что заказать. */
export function LowStock() {
  const { s } = useApp();
  const low = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  const shown = low.length === LOW_SHOWN + 1 ? low : low.slice(0, LOW_SHOWN),
    hidden = low.length - shown.length;
  return (
    <LinkCard href={links.plan} accent={low.length > 0}>
      <Title icon={TriangleAlert} tone={low.length ? "accent" : undefined} color={blockColor.low} right={<LinkArrow />}>
        {t("home.low")}
      </Title>
      {shown.map((l) => (
        // Блок бывает выше своих строк: он одной высоты с рамой. Тогда место делится между ними поровну.
        <Row key={l.rule.id} className="grow py-1.5!">
          {!l.yarn && <KindIcon kind={l.kind} className="size-4" />}
          <span className="min-w-0 flex-1 break-words text-sm font-medium">{l.name}</span>
          {l.yarn ? (
            <span className="max-w-3/5 shrink-0">
              <SkeinRow
                inline
                yarn={l.yarn}
                skeins={shelfSkeins(s, l.yarn.id)}
                className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1"
              />
            </span>
          ) : (
            <span className="whitespace-nowrap font-bold text-accent">{qty(l.kind, l.have)}</span>
          )}
        </Row>
      ))}
      {!low.length && (
        <div className="pt-4">
          <Muted>{t(s.minimums.length ? "home.lowNone" : "home.lowUnset")}</Muted>
        </div>
      )}
      {hidden > 0 && (
        <div className="pt-2">
          <Muted>{t("home.lowMore", { n: hidden })}</Muted>
        </div>
      )}
    </LinkCard>
  );
}
