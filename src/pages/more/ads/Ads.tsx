import { CircleDot, FilterX, Megaphone, Plus, Search, Store } from "lucide-react";
import { useState } from "react";
import { AD_STATUSES, type AdStatus, isAdPaid, spentOnAds } from "../../../../shared/ads";
import { hasWords } from "../../../../shared/names";
import type { Ad } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { zl } from "../../../lib/format";
import { links } from "../../../lib/links";
import { isInPeriod, periodName } from "../../../lib/period";
import { Button, Card, Confirm, Field, Muted, Note, Options, PeriodFilter, Select, Title, useParts } from "../../../ui";
import { AdRow } from "./AdRow";
import { AdSheet } from "./AdSheet";
import { AdRugSheet } from "./RugPicker";

/** Выбор в фильтре: записи без площадки. */
const NO_PLATFORM = "none";

/** Купленная реклама. Адрес #more/ads/<ковёр> показывает рекламу одного ковра. */
export function Ads({ path: [rugId], period: firstPeriod = "" }: { path: string[]; period?: string }) {
  const { s, act } = useApp();
  const [open, setOpen] = useState<Ad | "new" | null>(null),
    [linking, setLinking] = useState<Ad | null>(null),
    [removing, setRemoving] = useState<Ad | null>(null);
  const [query, setQuery] = useState(""),
    [period, setPeriod] = useState(firstPeriod),
    [platform, setPlatform] = useState(""),
    [status, setStatus] = useState<AdStatus | "">("");
  const rug = s.rugs.find((r) => r.id === rugId),
    ads = s.ads.filter((ad) => !rug || ad.rug_id === rug.id);
  const nameOf = (ad: Ad) => s.rugs.find((r) => r.id === ad.rug_id)?.name ?? ad.rug_name;
  const found = ads.filter(
    (ad) =>
      hasWords(`${nameOf(ad)} ${ad.comment}`, query) &&
      isInPeriod(ad.date, period) &&
      (!platform || (ad.platform_id ?? NO_PLATFORM) === platform) &&
      (!status || ad.status === status),
  );
  const { shown, more } = useParts(found, { resetOn: [rugId, query, period, platform, status].join(" ") });
  const isFiltered = !!(query.trim() || period || platform || status);
  const resetFilters = () => {
    setQuery("");
    setPeriod("");
    setPlatform("");
    setStatus("");
  };
  return (
    <div className="space-y-4">
      <Button primary className="w-full md:w-auto" icon={Plus} onClick={() => setOpen("new")}>
        {t("ad.add")}
      </Button>
      <Card>
        <Title icon={Megaphone}>{rug ? t("ad.listOf", { name: rug.name }) : t("ad.list")}</Title>
        {rug && (
          <a
            href={links.ads}
            className="mt-1 inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4"
          >
            {t("ad.showAll")}
          </a>
        )}
        {ads.length > 1 && (
          <div className="mt-4 grid gap-3 md:max-w-3xl">
            <Field
              label={t("ad.search")}
              icon={Search}
              type="search"
              required={false}
              placeholder={t("ad.searchExample")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <PeriodFilter days={ads.map((ad) => ad.date)} value={period} onChange={setPeriod} />
            <div className="grid gap-3 @half:grid-cols-2">
              <Select
                label={t("ad.platform")}
                icon={Store}
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
              >
                <option value="">{t("ad.anyPlatform")}</option>
                <Options items={s.platforms.filter((p) => ads.some((ad) => ad.platform_id === p.id))} />
                {ads.some((ad) => !ad.platform_id) && <option value={NO_PLATFORM}>{t("ad.noPlatform")}</option>}
              </Select>
              <Select
                label={t("ad.status")}
                icon={CircleDot}
                value={status}
                onChange={(e) => setStatus(e.target.value as AdStatus | "")}
              >
                <option value="">{t("ad.anyStatus")}</option>
                <Options items={AD_STATUSES.map((id) => ({ id, name: t(`ad.status.${id}`) }))} />
              </Select>
            </div>
          </div>
        )}
        <div className="mt-5 border-t border-line pt-5">
          {found.length > 0 && (
            <div className="text-sm text-muted">
              {t("buy.spent", { period: periodName(period) })}:{" "}
              <span className="whitespace-nowrap text-lg font-bold text-accent">{zl(spentOnAds(found))}</span>{" "}
              <span className="whitespace-nowrap">· {t("ad.count", { n: found.length })}</span>
              {found.some((ad) => !isAdPaid(ad.status)) && <div>{t("ad.notCounted")}</div>}
            </div>
          )}
          {shown.map((ad) => (
            <AdRow
              key={ad.id}
              ad={ad}
              onPickRug={() => setLinking(ad)}
              onEdit={() => setOpen(ad)}
              onRemove={() => setRemoving(ad)}
            />
          ))}
          {!found.length && (
            <div className="space-y-3 text-center">
              <Muted>{t(isFiltered ? "filter.none" : "ad.none")}</Muted>
              {isFiltered && (
                <Button icon={FilterX} onClick={resetFilters}>
                  {t("filter.reset")}
                </Button>
              )}
            </div>
          )}
          {more}
        </div>
      </Card>
      {open && <AdSheet ad={open === "new" ? null : open} rugId={rug?.id} onClose={() => setOpen(null)} />}
      {linking && <AdRugSheet ad={linking} onClose={() => setLinking(null)} />}
      {removing && (
        <Confirm
          title={t("ad.removeTitle")}
          onClose={() => setRemoving(null)}
          onConfirm={() => act("ad.remove", { ad_id: removing.id })}
        >
          <Note>{t("ad.removeHint", { p: zl(removing.cost) })}</Note>
        </Confirm>
      )}
    </div>
  );
}
