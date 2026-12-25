import { MAX_LENGTH, UNIT, WRITEOFF_REASONS } from "../../shared/domain";
import { yarnName } from "../../shared/yarn";
import { must } from "../errors";
import { writeOffGlue } from "../glue";
import { bad, date, type Input, int, oneOf, optionalText, uniqueList } from "../input";
import { addSkein, consume, giveBackUsage, remainder, useYarn, yarnCost } from "../stock";
import type { Tx } from "../tx";
import type { Actions } from "./types";

const MAX_WRITEOFF_SKEINS = 500;
const MAX_WRITEOFF_CANS = 100;

/** Списывает граммы из выбранных мотков одного цвета по порядку: первый целиком, потом следующий. */
async function writeOffYarn(tx: Tx, skeinIds: unknown[], qty: number): Promise<string> {
  let rest = qty,
    yarn_id = "";
  for (const id of skeinIds) {
    if (!rest) break;
    const s = await tx.get("skeins", id);
    must(s.state === "shelf", "skein_busy");
    if (yarn_id && s.yarn_id !== yarn_id) bad();
    yarn_id = s.yarn_id;
    const grams = Math.min(rest, s.weight_g),
      left = s.weight_g - grams;
    useYarn(tx, s, grams, null);
    tx.update("skeins", s, { weight_g: left, state: left ? "shelf" : "used" });
    rest -= grams;
  }
  must(!rest, "not_enough");
  return yarnName(await tx.get("yarns", yarn_id));
}

const writeOffDetails = (p: Input) => ({
  date: date(p.date),
  reason: oneOf(p.reason, WRITEOFF_REASONS),
  comment: optionalText(p.comment, MAX_LENGTH.comment),
});

export const stockActions: Actions = {
  /** Начатый моток, которого не было в учёте. */
  async "yarn.add_open"(tx, p) {
    const yarn = await tx.get("yarns", p.yarn_id),
      grams = int(p.weight_g, 1, yarn.skein_g);
    const last = await tx.db
      .prepare("SELECT cost, full_g FROM skeins WHERE yarn_id = ? ORDER BY rowid DESC LIMIT 1")
      .bind(yarn.id)
      .first<{ cost: number; full_g: number }>();
    addSkein(tx, null, yarn.id, yarn.skein_g, grams, last ? yarnCost(last.cost, yarn.skein_g, last.full_g) : 0);
    return { name: yarnName(yarn), grams };
  },

  /** Исправление веса. Стало меньше: разница тоже расход и попадает в журнал списаний.
   *  Стало больше: прежние ручные списания этого мотка уменьшаются. */
  async "skein.adjust"(tx, p) {
    const s = await tx.get("skeins", p.skein_id),
      yarn = await tx.get("yarns", s.yarn_id);
    must(s.state === "shelf", "skein_busy");
    const weight = int(p.weight_g, 0);
    if (weight < s.weight_g) useYarn(tx, s, s.weight_g - weight, null);
    else await giveBackUsage(tx, s, weight - s.weight_g);
    tx.update("skeins", s, { weight_g: weight, state: weight ? "shelf" : "used" });
    return { name: yarnName(yarn), from: s.weight_g, to: weight };
  },

  /** Банка клея-спрея закончилась. К ковру расход не привязан: одной банки хватает на несколько. */
  async "spray.empty"(tx, p) {
    const m = await tx.get("materials", p.material_id),
      { qty } = await remainder(tx, m.id);
    must(qty > 0, "not_enough");
    await consume(tx, "spray", m.id, Math.min(qty, UNIT.spray));
    return { name: m.name };
  },

  /** Ручное списание. Материал в единицах склада, пряжа и клей-основа в граммах. */
  async "stock.writeoff"(tx, p) {
    const qty = int(p.qty, 1),
      details = writeOffDetails(p);
    if (p.can_ids) {
      const name = await writeOffGlue(tx, uniqueList(p.can_ids, MAX_WRITEOFF_CANS), qty);
      return { name, kind: "glue", qty, ...details };
    }
    if (p.material_id) {
      const { id, kind, name } = await tx.get("materials", p.material_id);
      // У клея-основы нужно знать, из какой банки.
      if (kind === "glue") bad();
      await consume(tx, kind, id, qty);
      return { name, kind, qty, ...details };
    }
    const name = await writeOffYarn(tx, uniqueList(p.skein_ids, MAX_WRITEOFF_SKEINS), qty);
    return { name, kind: "yarn", qty, ...details };
  },
};
