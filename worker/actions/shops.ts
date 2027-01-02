import { isShopLinkOptional, KINDS, MAX_LENGTH, SHOP_PLATFORMS } from "../../shared/domain";
import { sameName } from "../../shared/names";
import type { Shop } from "../../shared/types";
import { must } from "../errors";
import { bad, type Input, oneOf, optionalText } from "../input";
import type { Tx } from "../tx";
import { freeName } from "./settings";
import type { ActionGroup } from "./types";

/** old: магазин, который правят. */
async function shopInput(tx: Tx, p: Input, old?: Shop) {
  const platform = oneOf(p.platform, SHOP_PLATFORMS);
  const kinds: unknown[] = Array.isArray(p.kinds) ? p.kinds : bad();
  must(kinds.length, "choose_kinds");
  for (const k of kinds) oneOf(k, KINDS);
  const url = optionalText(p.url, MAX_LENGTH.url);
  must(url ? /^https?:\/\/[^\s]+$/i.test(url) : isShopLinkOptional(platform), "bad_url");
  return {
    name: freeName(p, await tx.all("shops", { removed: 0 }), old, MAX_LENGTH.name),
    url,
    platform,
    kinds: KINDS.filter((k) => kinds.includes(k)).join(","),
    comment: optionalText(p.comment, MAX_LENGTH.comment),
  };
}

export const shopActions = {
  /** Если такой магазин раньше убрали, возвращаем его: иначе закупки разошлись бы по двум одинаковым. */
  async "shop.add"(tx, p) {
    const row = await shopInput(tx, p),
      removed = (await tx.all("shops", { removed: 1 })).find((x) => sameName(x.name, row.name));
    if (removed) tx.update("shops", removed, { ...row, removed: 0 });
    else tx.insert("shops", { ...row, removed: 0 });
    return { name: row.name };
  },

  async "shop.edit"(tx, p) {
    const shop = await tx.get("shops", p.shop_id),
      row = await shopInput(tx, p, shop);
    tx.update("shops", shop, row);
    return { name: row.name };
  },

  /** Прячет магазин из списка и выбора. В старых закупках название остаётся. */
  async "shop.remove"(tx, p) {
    const shop = await tx.get("shops", p.shop_id);
    must(!shop.removed, "not_found");
    tx.update("shops", shop, { removed: 1 });
    return { name: shop.name };
  },
} satisfies ActionGroup;
