import { ExternalLink, Pencil, Plus, Receipt, Store } from "lucide-react";
import { useState } from "react";
import type { Purchase, Shop } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { parseKinds } from "../../lib/stock";
import { Button, Card, Muted, Row, Title } from "../../ui";
import { BuySheet } from "./BuySheet";
import { ItemLine, itemsTotal } from "./ItemLine";
import { ShopSheet } from "./ShopSheet";

type Open = { sheet: "purchase"; purchase: Purchase | null } | { sheet: "shop"; shop: Shop | null };

/** Раздел «Закупки»: магазины и список закупок. */
export function Buy() {
  const { s } = useApp();
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="space-y-4">
      <Button
        primary
        className="w-full md:w-auto"
        icon={Plus}
        onClick={() => setOpen({ sheet: "purchase", purchase: null })}
      >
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
      <Card>
        <Title icon={Receipt}>{t("buy.list")}</Title>
        {!s.purchases.length && <Muted>{t("empty")}</Muted>}
        {s.purchases.map((purchase) => (
          <PurchaseCard key={purchase.id} purchase={purchase} onEdit={() => setOpen({ sheet: "purchase", purchase })} />
        ))}
      </Card>
      {open?.sheet === "purchase" && <BuySheet purchase={open.purchase} onClose={close} />}
      {open?.sheet === "shop" && <ShopSheet shop={open.shop} onClose={close} />}
    </div>
  );
}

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

function PurchaseCard({ purchase: p, onEdit }: { purchase: Purchase; onEdit: () => void }) {
  const { s } = useApp();
  const shop = s.shops.find((x) => x.id === p.shop_id)?.name;
  return (
    <article className="mt-3 rounded-2xl border border-line px-4 py-2">
      <div className="flex items-center gap-3 py-1">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{day(p.bought_on)}</div>
          <Muted>{shop ?? `${t("f.shop")}: ${t("f.none").toLowerCase()}`}</Muted>
        </div>
        <span className="whitespace-nowrap text-lg font-bold">{zl(itemsTotal(p.items))}</span>
        <Button
          icon={Pencil}
          aria-label={t("buy.itemEdit", { name: t("buy.edit", { d: day(p.bought_on) }) })}
          className="px-3"
          onClick={onEdit}
        />
      </div>
      {p.items.map((i) => (
        <div key={i.id} className="border-t border-line">
          <ItemLine item={i} />
        </div>
      ))}
    </article>
  );
}
