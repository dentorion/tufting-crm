import { spentOnAds } from "../../shared/ads";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { useApp } from "../lib/api";
import { zl } from "../lib/format";
import { links } from "../lib/links";

/** «Реклама: 25,00 zł» со ссылкой на записи ковра. Рекламы не было: пусто. */
export function RugAds({ rug }: { rug: Rug }) {
  const { s } = useApp();
  const ads = s.ads.filter((ad) => ad.rug_id === rug.id);
  if (!ads.length) return null;
  return (
    <a
      href={links.rugAds(rug.id)}
      className="inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4"
    >
      {t("ad.ofRug", { p: zl(spentOnAds(ads)) })}
    </a>
  );
}
