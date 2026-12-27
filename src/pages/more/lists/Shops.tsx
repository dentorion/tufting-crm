import { ExternalLink, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import type { Shop } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { kindIcon } from "../../../lib/icons";
import { parseKinds } from "../../../lib/stock";
import { Button, Row } from "../../../ui";
import { ShopSheet } from "./ShopSheet";

/** Где покупаем материалы. Магазин выбирают в закупке. */
export function Shops() {
  const { s } = useApp();
  const [open, setOpen] = useState<Shop | "new" | null>(null);
  return (
    <>
      {s.shops.map((shop) => (
        <ShopRow key={shop.id} shop={shop} onEdit={() => setOpen(shop)} />
      ))}
      <Button icon={Plus} className="mt-3" onClick={() => setOpen("new")}>
        {t("shop.add")}
      </Button>
      {open && <ShopSheet shop={open === "new" ? null : open} onClose={() => setOpen(null)} />}
    </>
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
