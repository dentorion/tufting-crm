import { Spool } from "lucide-react";
import { averagePrice } from "../../../shared/prices";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today } from "../../lib/format";
import { links } from "../../lib/links";
import { Money, Muted, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Ведёт к закупкам пряжи: из них и складывается цена. */
export function YarnPrice() {
  const price = averagePrice(useApp().s, "yarn", { to: today() });
  return (
    <LinkCard href={links.purchases("yarn")}>
      <Title icon={Spool} right={<LinkArrow />}>
        {t("home.yarnPrice")}
      </Title>
      <div className="pt-4">
        {price === null ? (
          <Muted>{t("home.noPrice")}</Muted>
        ) : (
          <>
            <Money gr={price} className="text-4xl" />
            <Muted>{t("home.per100")}</Muted>
          </>
        )}
      </div>
    </LinkCard>
  );
}
