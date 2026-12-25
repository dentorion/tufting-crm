import { isShopLinkOptional, KINDS, MAX_LENGTH, SHOP_PLATFORMS } from "../../shared/domain";
import { must } from "../errors";
import { bad, type Input, oneOf, optionalText, text } from "../input";
import type { Actions } from "./types";

function shopInput(p: Input) {
  const platform = oneOf(p.platform, SHOP_PLATFORMS);
  const kinds: unknown[] = Array.isArray(p.kinds) ? p.kinds : bad();
  must(kinds.length, "choose_kinds");
  for (const k of kinds) oneOf(k, KINDS);
  const url = optionalText(p.url, MAX_LENGTH.url);
  must(url ? /^https?:\/\/[^\s]+$/i.test(url) : isShopLinkOptional(platform), "bad_url");
  return {
    name: text(p.name, MAX_LENGTH.name),
    url,
    platform,
    kinds: KINDS.filter((k) => kinds.includes(k)).join(","),
    comment: optionalText(p.comment, MAX_LENGTH.comment),
  };
}

export const shopActions: Actions = {
  async "shop.add"(tx, p) {
    const row = shopInput(p);
    tx.insert("shops", row);
    return { name: row.name };
  },

  async "shop.edit"(tx, p) {
    const shop = await tx.get("shops", p.shop_id),
      row = shopInput(p);
    tx.update("shops", shop, row);
    return { name: row.name };
  },
};
