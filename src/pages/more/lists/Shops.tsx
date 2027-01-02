import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Shop } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { parseKinds } from "../../../lib/stock";
import { Button, Confirm, IconButton, KindIcon, Note, Row } from "../../../ui";
import { ShopSheet } from "./ShopSheet";

/** Где покупаем материалы. Магазин выбирают в закупке. */
export function Shops() {
  const { s, act } = useApp();
  const [open, setOpen] = useState<Shop | "new" | null>(null),
    [removing, setRemoving] = useState<Shop | null>(null);
  return (
    <>
      {s.shops
        .filter((shop) => !shop.removed)
        .map((shop) => (
          <ShopRow key={shop.id} shop={shop} onEdit={() => setOpen(shop)} onRemove={() => setRemoving(shop)} />
        ))}
      <Button icon={Plus} className="mt-3" onClick={() => setOpen("new")}>
        {t("shop.add")}
      </Button>
      {open && <ShopSheet shop={open === "new" ? null : open} onClose={() => setOpen(null)} />}
      {removing && (
        <Confirm
          title={t("del.title", { name: removing.name })}
          onClose={() => setRemoving(null)}
          onConfirm={() => act("shop.remove", { shop_id: removing.id })}
        >
          <Note>{t("shop.removeHint")}</Note>
        </Confirm>
      )}
    </>
  );
}

type ShopRowProps = { shop: Shop; onEdit: () => void; onRemove: () => void };
function ShopRow({ shop, onEdit, onRemove }: ShopRowProps) {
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
          {parseKinds(shop.kinds).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <KindIcon kind={k} />
              {t(`kind.${k}`)}
            </span>
          ))}
        </div>
        {shop.comment && <div className="break-words text-sm">{shop.comment}</div>}
      </div>
      <div className="-mr-2 flex shrink-0">
        <IconButton icon={Pencil} label={t("set.edit", { name: shop.name })} onClick={onEdit} />
        <IconButton danger icon={Trash2} label={t("set.remove", { name: shop.name })} onClick={onRemove} />
      </div>
    </Row>
  );
}
