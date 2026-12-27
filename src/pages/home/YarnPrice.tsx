import { Spool } from "lucide-react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { links } from "../../lib/links";
import { Money, Muted, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Ведёт к закупкам пряжи: из них и складывается цена. */
export function YarnPrice({ className }: { className: string }) {
  const price = useApp().s.yarn_price_100g;
  return (
    <LinkCard href={links.purchases("yarn")} className={className}>
      <Title icon={Spool} right={<LinkArrow />}>
        {t("home.yarnPrice")}
      </Title>
      <div className="pt-3">
        {price === null ? (
          <div className="text-4xl font-bold text-muted/60">—</div>
        ) : (
          <Money gr={price} className="text-4xl" />
        )}
        <Muted>{t("home.per100")}</Muted>
      </div>
    </LinkCard>
  );
}
