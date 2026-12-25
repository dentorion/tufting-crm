import { ShoppingCart, Store } from "lucide-react";
import { useState } from "react";
import { isShopLinkOptional, KINDS, MAX_LENGTH, SHOP_PLATFORMS, type ShopPlatform } from "../../../shared/domain";
import type { Shop } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { kindIcon } from "../../lib/icons";
import { parseKinds } from "../../lib/stock";
import { Field, MultiSelect, Select, Sheet } from "../../ui";

export function ShopSheet({ shop, onClose }: { shop: Shop | null; onClose: () => void }) {
  const { act } = useApp();
  const [platform, setPlatform] = useState<ShopPlatform>(shop?.platform ?? "allegro"),
    [kinds, setKinds] = useState(() => parseKinds(shop?.kinds ?? ""));
  const linkOptional = isShopLinkOptional(platform);
  const save = (f: Record<string, string>) => {
    const body = { name: f.name, url: f.url.trim(), comment: f.comment.trim(), platform, kinds };
    return shop ? act("shop.edit", { ...body, shop_id: shop.id }) : act("shop.add", body);
  };
  return (
    <Sheet icon={Store} title={t(shop ? "buy.editShop" : "buy.addShop")} onClose={onClose} onSubmit={save}>
      <Field label={t("f.name")} name="name" maxLength={MAX_LENGTH.name} defaultValue={shop?.name} />
      <Select
        label={t("shop.platform")}
        icon={ShoppingCart}
        value={platform}
        onChange={(e) => setPlatform(e.target.value as ShopPlatform)}
      >
        {SHOP_PLATFORMS.map((p) => (
          <option key={p} value={p}>
            {t(`platform.${p}`)}
          </option>
        ))}
      </Select>
      <Field
        label={t(linkOptional ? "shop.linkOptional" : "f.link")}
        name="url"
        type="url"
        placeholder="https://"
        required={!linkOptional}
        maxLength={MAX_LENGTH.url}
        defaultValue={shop?.url}
      />
      <MultiSelect
        label={t("shop.kinds")}
        none={t("shop.kindsNone")}
        value={kinds}
        onChange={setKinds}
        items={KINDS.map((k) => [k, t(`kind.${k}`), kindIcon[k]])}
      />
      <Field
        label={t("shop.comment")}
        name="comment"
        required={false}
        maxLength={MAX_LENGTH.comment}
        placeholder={t("shop.commentHint")}
        defaultValue={shop?.comment}
      />
    </Sheet>
  );
}
