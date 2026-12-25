import { MAX_LENGTH } from "../../shared/domain";
import type { Sale } from "../../shared/types";
import { must } from "../errors";
import { date, int, optionalInt, optionalText } from "../input";
import type { Tx } from "../tx";
import { moveRug } from "../workshop";
import { glueBacking } from "./rugs";
import type { Actions } from "./types";

async function activePlatform(tx: Tx, id: unknown): Promise<string> {
  const platform = await tx.get("platforms", id);
  must(!platform.removed, "not_found");
  return platform.id;
}

export const saleActions: Actions = {
  async "rug.list"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && !rug.listed, "wrong_stage");
    const price = int(p.price, 0);
    moveRug(tx, rug, { listed: 1, list_price: price });
    return { rug: rug.name, price };
  },

  async "rug.unlist"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && rug.listed, "wrong_stage");
    moveRug(tx, rug, { listed: 0 });
    return { rug: rug.name };
  },

  /** Куплен и отправлен. Если ткани на ковре нет, нужно ответить: приклеили перед отправкой или отправили так. */
  async "rug.sell"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready", "wrong_stage");
    must(rug.has_backing || typeof p.has_backing === "boolean", "choose_backing");
    const backed = !rug.has_backing && p.has_backing === true ? await glueBacking(tx, p, rug) : {};
    const price = int(p.price, 0);
    tx.insert("sales", {
      rug_id: rug.id,
      price,
      sold_on: date(p.date),
      platform: p.platform ? await activePlatform(tx, p.platform) : null,
      fee: optionalInt(p.fee, 0),
      shipping: optionalInt(p.shipping, 0),
      comment: optionalText(p.comment, MAX_LENGTH.comment),
    });
    moveRug(tx, rug, { stage: "sold", listed: 0, ...backed });
    return { rug: rug.name, price };
  },

  /** Возврат: продажа остаётся в истории, ковёр снова на складе. */
  async "rug.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "sold", "wrong_stage");
    const sale = await tx.db
      .prepare("SELECT * FROM sales WHERE rug_id = ? AND returned_on IS NULL")
      .bind(rug.id)
      .first<Sale>();
    must(sale, "not_found");
    const returned_on = date(p.date);
    must(returned_on >= sale.sold_on, "return_too_early");
    tx.update("sales", sale, { returned_on, return_comment: optionalText(p.comment, MAX_LENGTH.comment) });
    moveRug(tx, rug, { stage: "ready" });
    return { rug: rug.name, price: sale.price };
  },
};
