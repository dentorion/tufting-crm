import { isShopLinkOptional, KINDS, MAX_LENGTH, SHOP_PLATFORMS } from "../../shared/domain";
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
    name: freeName(p, await tx.all("shops"), old, MAX_LENGTH.name),
    url,
    platform,
    kinds: KINDS.filter((k) => kinds.includes(k)).join(","),
    comment: optionalText(p.comment, MAX_LENGTH.comment),
  };
}

export const shopActions = {
  async "shop.add"(tx, p) {
    const row = await shopInput(tx, p);
    tx.insert("shops", row);
    return { name: row.name };
  },

  async "shop.edit"(tx, p) {
    const shop = await tx.get("shops", p.shop_id),
      row = await shopInput(tx, p, shop);
    tx.update("shops", shop, row);
    return { name: row.name };
  },
} satisfies ActionGroup;
