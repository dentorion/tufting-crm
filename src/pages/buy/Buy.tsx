import { LayoutGrid, type LucideIcon, Pencil, Plus, Receipt } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { BoughtItem, Purchase } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { purchaseKind } from "../../lib/links";
import { BUY_KINDS, productOf, purchasesWith } from "../../lib/stock";
import { Button, Card, Chips, Muted, Title } from "../../ui";
import { BuySheet } from "./BuySheet";
import { ItemLine, itemsTotal } from "./ItemLine";

/** Раздел «Закупки». Магазины лежат в «Ещё». link: вид из адреса, например #buy/yarn. */
export function Buy({ link }: { link?: string }) {
  const { s } = useApp();
  const [open, setOpen] = useState<Purchase | "new" | null>(null),
    [kind, setKind] = useState<Kind | undefined>(() => purchaseKind(link));
  const addPurchase = () => setOpen("new");
  const shown = purchasesWith(s, kind);

  return (
    <div className="space-y-4">
      <Button primary className="w-full md:w-auto" icon={Plus} onClick={addPurchase}>
        {t("buy.add")}
      </Button>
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
        <div className="mt-3 space-y-3 empty:hidden">
          {shown.map((purchase) => (
            <PurchaseCard key={purchase.id} purchase={purchase} kind={kind} onEdit={() => setOpen(purchase)} />
          ))}
        </div>
      </Card>
      {open && <BuySheet purchase={open === "new" ? null : open} firstKind={kind} onClose={() => setOpen(null)} />}
    </div>
  );
}

const kindChip = (k: Kind): [Kind, string, LucideIcon] => [
  k,
  t(k === "tool" ? "stock.tools" : `kind.${k}`),
  kindIcon[k],
];

/** Закупка целиком. Фон чередуется, чтобы соседние закупки не сливались. kind: выбранный вид, товары других видов приглушены. */
function PurchaseCard({ purchase: p, kind, onEdit }: { purchase: Purchase; kind?: Kind; onEdit: () => void }) {
  const { s } = useApp();
  const isOther = (i: BoughtItem) => kind !== undefined && productOf(s, i).kind !== kind;
  const matching = p.items.filter((i) => !isOther(i));
  const shop = s.shops.find((x) => x.id === p.shop_id)?.name;
  return (
    <article className="rounded-2xl border border-line px-4 py-2 odd:bg-stripe even:bg-paper">
      <div className="flex items-center gap-3 py-1">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{day(p.bought_on)}</div>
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
      {p.items.map((i) => (
        <div key={i.id} className="border-t border-line">
          <ItemLine item={i} dim={isOther(i)} />
        </div>
      ))}
    </article>
  );
}
