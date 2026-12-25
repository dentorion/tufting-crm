import { ExternalLink, LayoutGrid, type LucideIcon, Pencil, Plus, Receipt, Store } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { BoughtItem, Purchase, Shop } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { purchaseKind } from "../../lib/links";
import { BUY_KINDS, parseKinds, productOf, purchasesWith } from "../../lib/stock";
import { Button, Card, Chips, Muted, Row, Title } from "../../ui";
import { BuySheet } from "./BuySheet";
import { ItemLine, itemsTotal } from "./ItemLine";
import { ShopSheet } from "./ShopSheet";

type Open = { sheet: "purchase"; purchase: Purchase | null } | { sheet: "shop"; shop: Shop | null };

/** Раздел «Закупки»: магазины и список закупок. link: вид из адреса, например #buy/yarn. */
export function Buy({ link }: { link?: string }) {
  const { s } = useApp();
  const linked = purchaseKind(link);
  const [open, setOpen] = useState<Open | null>(null),
    [kind, setKind] = useState<Kind | undefined>(linked);
  const close = () => setOpen(null);
  const addPurchase = () => setOpen({ sheet: "purchase", purchase: null });
  const shown = purchasesWith(s, kind);

  // Пришли по ссылке за одним видом: список ниже магазинов, поэтому сразу показываем его.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (linked) list.current?.scrollIntoView({ block: "start" });
  }, [linked]);

  return (
    <div className="space-y-4">
      <Button primary className="w-full md:w-auto" icon={Plus} onClick={addPurchase}>
        {t("buy.add")}
      </Button>
      <Card>
        <Title icon={Store}>{t("buy.shops")}</Title>
        {s.shops.map((shop) => (
          <ShopRow key={shop.id} shop={shop} onEdit={() => setOpen({ sheet: "shop", shop })} />
        ))}
        <Button icon={Plus} className="mt-3" onClick={() => setOpen({ sheet: "shop", shop: null })}>
          {t("buy.addShop")}
        </Button>
      </Card>
      <div ref={list} className="scroll-mt-4">
        <Card>
          <div className="mb-4">
            <Title icon={Receipt}>{t("buy.list")}</Title>
          </div>
          <Chips
            label={t("buy.filter")}
            value={kind ?? "all"}
            onChange={(k) => setKind(k === "all" ? undefined : k)}
            items={[["all", t("buy.all"), LayoutGrid], ...BUY_KINDS.map(kindChip)]}
          />
          {!shown.length && (
            <div className="space-y-3 pt-5 text-center">
              <Muted>{t(`buy.none.${kind ?? "all"}`)}</Muted>
              <Button icon={Plus} onClick={addPurchase}>
                {t("buy.add")}
              </Button>
            </div>
          )}
          {shown.map((purchase) => (
            <PurchaseCard
              key={purchase.id}
              purchase={purchase}
              kind={kind}
              onEdit={() => setOpen({ sheet: "purchase", purchase })}
            />
          ))}
        </Card>
      </div>
      {open?.sheet === "purchase" && <BuySheet purchase={open.purchase} firstKind={kind} onClose={close} />}
      {open?.sheet === "shop" && <ShopSheet shop={open.shop} onClose={close} />}
    </div>
  );
}

const kindChip = (k: Kind): [Kind, string, LucideIcon] => [
  k,
  t(k === "tool" ? "stock.tools" : `kind.${k}`),
  kindIcon[k],
];

function ShopRow({ shop, onEdit }: { shop: Shop; onEdit: () => void }) {
  return (
    <Row>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {shop.url ? (
            <a
              className="inline-flex items-center gap-1.5 font-semibold text-accent underline underline-offset-4"
              href={shop.url}
              target="_blank"
              rel="noreferrer"
            >
              {shop.name}
              <ExternalLink aria-hidden className="size-4" />
            </a>
          ) : (
            <span className="font-semibold">{shop.name}</span>
          )}
          <span className="rounded-md bg-raised px-2 py-0.5 text-xs text-muted">{t(`platform.${shop.platform}`)}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          {parseKinds(shop.kinds).map((k) => {
            const Icon = kindIcon[k];
            return (
              <span key={k} className="inline-flex items-center gap-1.5">
                <Icon aria-hidden className="size-4" />
                {t(`kind.${k}`)}
              </span>
            );
          })}
        </div>
        {shop.comment && <div className="break-words text-sm">{shop.comment}</div>}
      </div>
      <Button aria-label={`${t("frames.edit")}: ${shop.name}`} icon={Pencil} className="px-3" onClick={onEdit} />
    </Row>
  );
}

/** Закупка целиком. kind: выбранный вид, товары других видов приглушены. */
function PurchaseCard({ purchase: p, kind, onEdit }: { purchase: Purchase; kind?: Kind; onEdit: () => void }) {
  const { s } = useApp();
  const isOther = (i: BoughtItem) => kind !== undefined && productOf(s, i).kind !== kind;
  const matching = p.items.filter((i) => !isOther(i));
  const shop = s.shops.find((x) => x.id === p.shop_id)?.name;
  return (
    <article className="mt-3 rounded-2xl border border-line px-4 py-2">
      <div className="flex items-center gap-3 py-1">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{day(p.bought_on)}</div>
          <Muted>{shop ?? `${t("f.shop")}: ${t("f.none").toLowerCase()}`}</Muted>
        </div>
        <div className="text-right">
          <div className="whitespace-nowrap text-lg font-bold">{zl(itemsTotal(p.items))}</div>
          {kind && matching.length < p.items.length && (
            <div className="text-sm text-accent">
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
      {p.items.map((i) => (
        <div key={i.id} className="border-t border-line">
          <ItemLine item={i} dim={isOther(i)} />
        </div>
      ))}
    </article>
  );
}
