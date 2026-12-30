import { TriangleAlert } from "lucide-react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { qty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { links } from "../../lib/links";
import { planLine } from "../../lib/stock";
import { Muted, Row, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Остальное видно в плане закупки, куда ведёт блок. Четвёртую строку показываем вместо «И ещё: 1». */
const LOW_SHOWN = 3;

/** Что пора заказать. Контур появляется, только когда есть что заказать. */
export function LowStock({ className }: { className: string }) {
  const { s } = useApp();
  const low = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  const shown = low.length === LOW_SHOWN + 1 ? low : low.slice(0, LOW_SHOWN),
    hidden = low.length - shown.length;
  return (
    <LinkCard href={links.plan} accent={low.length > 0} className={className}>
      <Title icon={TriangleAlert} tone={low.length ? "accent" : undefined} right={<LinkArrow />}>
        {t("home.low")}
      </Title>
      {shown.map((l) => {
        const Icon = kindIcon[l.kind];
        return (
          <Row key={l.rule.id}>
            {l.yarn ? (
              <span
                title={l.yarn.color}
                className="size-5 shrink-0 rounded-md border border-edge"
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
