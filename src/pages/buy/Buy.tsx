import { FilterX, LayoutGrid, Pencil, Plus } from "lucide-react";
import { type ReactElement, useState } from "react";
import { type Kind, KINDS } from "../../../shared/domain";
import { averagePrice, isPriced } from "../../../shared/prices";
import { itemsTotal, spentOn } from "../../../shared/purchases";
import type { PurchaseItem, Purchase } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, zl } from "../../lib/format";
import { purchaseKind } from "../../lib/links";
import { isInPeriod, periodName } from "../../lib/period";
import { hasGoods, kindName, productOf, purchasesWith } from "../../lib/stock";
import { Button, Card, Chips, KindIcon, Muted, PeriodFilter, useParts } from "../../ui";
import { BuySheet } from "./BuySheet";
import { ItemLine } from "./ItemLine";
import { Prices } from "./Prices";

/** У этих видов среднюю цену пишем рядом с суммой. У пряжи и клея-основы она есть в «Изменении цен». */
const AVERAGED = ["canvas", "backing", "spray", "stick"] as const satisfies Kind[];

/** Раздел «Закупки». Магазины лежат в «Ещё». link: вид из адреса, например #buy/yarn. firstPeriod: какой период показать сначала. */
export function Buy({ link, firstPeriod = "" }: { link?: string; firstPeriod?: string }) {
  const { s } = useApp();
  const [open, setOpen] = useState<Purchase | "new" | null>(null),
    [kind, setKind] = useState<Kind | undefined>(() => purchaseKind(link)),
    [period, setPeriod] = useState(firstPeriod);
  const addPurchase = () => setOpen("new");
  const found = purchasesWith(s, kind).filter((p) => isInPeriod(p.bought_on, period));
  const averaged = AVERAGED.find((k) => k === kind),
    average = averaged && averagePrice({ purchases: found, materials: s.materials }, averaged);
  const { shown, more } = useParts(found, { resetOn: `${kind} ${period}` });

  return (
    <div className="space-y-4">
      <Button primary className="w-full md:w-auto" icon={Plus} onClick={addPurchase}>
        {t("buy.add")}
      </Button>
      <Card>
        <Chips
          spaced
          label={t("buy.filter")}
          value={kind ?? "all"}
          onChange={(k) => setKind(k === "all" ? undefined : k)}
          items={[["all", t("buy.all"), LayoutGrid], ...KINDS.map(kindChip)]}
        />
        <div className="mt-4 md:max-w-md">
          <PeriodFilter days={s.purchases.map((p) => p.bought_on)} value={period} onChange={setPeriod} />
        </div>
        {/* Линия и отступ отделяют фильтры от списка. */}
        <div className="mt-6 border-t border-line pt-6">
          {!found.length && (
            <div className="space-y-3 text-center">
              <Muted>{t(period ? "filter.none" : `buy.none.${kind ?? "all"}`)}</Muted>
              {period ? (
                <Button
                  icon={FilterX}
                  onClick={() => {
                    setKind(undefined);
                    setPeriod("");
                  }}
                >
                  {t("filter.reset")}
                </Button>
              ) : (
                <Button icon={Plus} onClick={addPurchase}>
                  {t("buy.add")}
                </Button>
              )}
            </div>
          )}
          {found.length > 0 && (
            <div className="mb-4 flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
              <span>
                {[t("buy.spent", { period: periodName(period) }), kind && kindName(kind).toLowerCase()]
                  .filter(Boolean)
                  .join(", ")}
                :
              </span>
              <span className="whitespace-nowrap text-lg font-bold text-accent">
                {zl(spentOn(found, (i) => !kind || productOf(s, i).kind === kind))}
              </span>
              {averaged && average && (
                <span className="whitespace-nowrap">
                  · {t("buy.average")} <span className="font-semibold text-ink">{zl(Math.round(average))}</span>{" "}
                  {t("buy.per", { u: t(`prices.per.${averaged}`) })}
                </span>
              )}
              <span className="whitespace-nowrap">· {t("buy.count", { n: found.length })}</span>
            </div>
          )}
          {found.length > 0 && kind && isPriced(kind) && (
            <Prices purchases={found} period={periodName(period)} kind={kind} />
          )}
          <div className="space-y-3 empty:hidden">
            {shown.map((purchase) => (
              <PurchaseCard key={purchase.id} purchase={purchase} kind={kind} onEdit={() => setOpen(purchase)} />
            ))}
          </div>
          {more}
        </div>
      </Card>
      {open && <BuySheet purchase={open === "new" ? null : open} firstKind={kind} onClose={() => setOpen(null)} />}
    </div>
  );
}

const kindChip = (k: Kind): [Kind, string, ReactElement] => [k, kindName(k), <KindIcon kind={k} />];

/** Закупка целиком. Фон чередуется, чтобы соседние закупки не сливались. kind: выбранный вид, товары других видов приглушены. */
function PurchaseCard({ purchase: p, kind, onEdit }: { purchase: Purchase; kind?: Kind; onEdit: () => void }) {
  const { s } = useApp();
  const isOther = (i: PurchaseItem) => kind !== undefined && productOf(s, i).kind !== kind;
  const matching = p.items.filter((i) => !isOther(i));
  const shop = s.shops.find((x) => x.id === p.shop_id)?.name;
  return (
    <article className="rounded-2xl border-flow px-4 py-2 odd:[--fill:var(--color-stripe-warm)] even:[--fill:var(--color-stripe)]">
      <div className="flex items-center gap-3 py-1">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{day(p.bought_on)}</div>
          {!!p.off_stock && hasGoods(s, p) && (
            <span className="my-0.5 inline-block rounded-md bg-raised px-2 py-0.5 text-xs text-muted">
              {t("buy.offMark")}
            </span>
          )}
          <Muted>{shop ?? `${t("f.shop")}: ${t("f.none").toLowerCase()}`}</Muted>
        </div>
        <div className="text-right">
          <div className="whitespace-nowrap text-lg font-bold text-accent">{zl(itemsTotal(p.items))}</div>
          {kind && matching.length < p.items.length && (
            <div className="text-sm text-muted">
              {t(`kind.${kind}`)}: <span className="whitespace-nowrap">{zl(itemsTotal(matching))}</span>
            </div>
          )}
        </div>
        <Button
          icon={Pencil}
          aria-label={t("buy.itemEdit", { name: t("buy.edit", { d: day(p.bought_on) }) })}
          className="px-3"
          onClick={onEdit}
        />
      </div>
      {p.comment && <div className="break-words pb-2 text-sm text-muted">{p.comment}</div>}
      {p.items.map((i) => (
        <div key={i.id} className="border-t border-line">
          <ItemLine item={i} dim={isOther(i)} />
        </div>
      ))}
    </article>
  );
}
