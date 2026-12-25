import { MAX_LENGTH, stepOf } from "../../shared/domain";
import { settle } from "../../shared/returns";
import type { RugRow, SkeinRow } from "../../shared/types";
import { must } from "../errors";
import { bad, type Input, int, optionalText, text, uniqueList } from "../input";
import { consume, useYarn } from "../stock";
import type { Tx } from "../tx";
import { isGlued, moveRug } from "../workshop";
import type { Actions } from "./types";

const MAX_SKEINS_AT_ONCE = 200;
const MAX_BACKING_W_CM = 2_000;
const MAX_BACKING_L_CM = 5_000;

/** Приклейка антискользящей ткани: сама ткань (или бесплатный обрезок) и палочки.
 *  Спрей по коврам не делим: он списывается банкой, когда закончится. */
export async function glueBacking(tx: Tx, p: Input, rug: RugRow): Promise<Partial<RugRow>> {
  const link = { rug_id: rug.id },
    scrap = p.scrap === true;
  if (!scrap) {
    const area = int(p.backing_w, 1, MAX_BACKING_W_CM) * int(p.backing_l, 1, MAX_BACKING_L_CM);
    await consume(tx, "backing", p.backing_id, area, link);
  }
  if (p.stick_id) await consume(tx, "stick", p.stick_id, int(p.stick_qty, 1), link);
  return { has_backing: 1, scrap_backing: scrap ? 1 : 0, backed_at: new Date().toISOString() };
}

/** Остаток мотка можно сразу передать другому ковру на том же полотне. */
async function nextRug(tx: Tx, from: RugRow, id: unknown): Promise<string> {
  const to = await tx.get("rugs", id);
  must(to.stage === "tufting" && to.canvas_id === from.canvas_id && to.id !== from.id, "wrong_stage");
  return to.id;
}

/** Мотки одного вида, которые числятся за ковром. */
async function takenSkeins(tx: Tx, rug: RugRow, yarnId: unknown): Promise<SkeinRow[]> {
  if (typeof yarnId !== "string") return bad();
  const { results } = await tx.db
    .prepare("SELECT * FROM skeins WHERE rug_id = ? AND yarn_id = ? AND state = 'rug' ORDER BY rowid")
    .bind(rug.id, yarnId)
    .all<SkeinRow>();
  must(results.length, "skein_busy");
  return results;
}

const leftovers = (v: unknown): number[] =>
  Array.isArray(v) && v.length <= MAX_SKEINS_AT_ONCE ? v.map((grams) => int(grams, 1)) : bad();

/** Ковёр острижен или его ещё только собираются стричь. */
const isShearing = (rug: RugRow) => rug.stage === "wait_shear" || rug.stage === "shearing";

export const rugActions: Actions = {
  /** Свой статус внутри текущего этапа. Пустой status_id возвращает основной. */
  async "rug.status"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id),
      step = stepOf(rug);
    const status = await tx.get("statuses", p.status_id || step);
    must(status.stage === step, "wrong_stage");
    tx.update("rugs", rug, { status_id: status.system ? null : status.id });
    return { rug: rug.name, name: status.name };
  },

  async "rug.add"(tx, p) {
    const c = await tx.get("canvases", p.canvas_id);
    must(c.stage === "tufting", "wrong_stage");
    must(!(await isGlued(tx, c)), "glue_recorded");
    const name = text(p.name, MAX_LENGTH.name),
      width_cm = int(p.width_cm, 1),
      length_cm = int(p.length_cm, 1);
    const fits = (w: number, l: number) => w <= c.work_w_cm && l <= c.work_l_cm;
    must(fits(width_cm, length_cm) || fits(length_cm, width_cm), "rug_too_big");
    tx.insert("rugs", { canvas_id: c.id, name, width_cm, length_cm, stage: "tufting" });
    return { rug: name, number: c.number };
  },

  async "skein.take"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "tufting", "wrong_stage");
    const ids = uniqueList(p.skein_ids, MAX_SKEINS_AT_ONCE);
    let grams = 0;
    for (const id of ids) {
      const s = await tx.get("skeins", id);
      must(s.state === "shelf", "skein_busy");
      grams += s.weight_g;
      tx.update("skeins", s, { state: "rug", rug_id: rug.id });
    }
    return { rug: rug.name, count: ids.length, grams };
  },

  /** Возврат отдельных мотков посреди работы: остальные остаются у ковра. Вес прежний — моток не трогали,
   *  меньше — разница ушла в ковёр, ноль — моток закончился. */
  async "skein.back"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    const list = uniqueList(p.skeins, MAX_SKEINS_AT_ONCE) as Input[];
    if (new Set(list.map((x) => x.skein_id)).size !== list.length) bad();
    let used = 0;
    for (const x of list) {
      const s = await tx.get("skeins", x.skein_id),
        left = int(x.weight_g, 0);
      must(s.state === "rug" && s.rug_id === rug.id, "skein_busy");
      must(left <= s.weight_g, "weight_too_big");
      if (left < s.weight_g) useYarn(tx, s, s.weight_g - left, rug.id);
      tx.update("skeins", s, { weight_g: left, state: left ? "shelf" : "used", rug_id: null });
      used += s.weight_g - left;
    }
    return { rug: rug.name, count: list.length, grams: used };
  },

  /** Сдача пряжи по видам: сколько целых мотков вернулось и сколько весят остатки. Всё, что не вернулось, ушло в ковёр. */
  async "skein.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    const yarns = uniqueList(p.yarns, MAX_SKEINS_AT_ONCE) as Input[];
    if (new Set(yarns.map((y) => y.yarn_id)).size !== yarns.length) bad();
    let count = 0,
      grams = 0;
    for (const y of yarns) {
      const taken = await takenSkeins(tx, rug, y.yarn_id),
        result = settle(taken, int(y.whole, 0), leftovers(y.left));
      must(result.error === undefined, result.error!);
      const to = y.to_rug_id ? await nextRug(tx, rug, y.to_rug_id) : null;
      for (const s of taken) {
        const left = result.left.get(s.id)!,
          rug_id = left ? to : null;
        if (left < s.weight_g) useYarn(tx, s, s.weight_g - left, rug.id);
        tx.update("skeins", s, { weight_g: left, state: !left ? "used" : rug_id ? "rug" : "shelf", rug_id });
      }
      count += taken.length;
      grams += result.used;
    }
    return { rug: rug.name, count, grams };
  },

  async "rug.tufted"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "tufting", "wrong_stage");
    must(!(await tx.exists("SELECT 1 FROM skeins WHERE rug_id = ?", rug.id)), "return_yarn_first");
    moveRug(tx, rug, { stage: "tufted" });
    return { rug: rug.name };
  },

  async "rug.shear"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "wait_shear", "wrong_stage");
    moveRug(tx, rug, { stage: "shearing" });
    return { rug: rug.name };
  },

  /** Испорчен при стрижке. Материалы, которые на него ушли, на склад не возвращаются. */
  async "rug.spoil"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(isShearing(rug), "wrong_stage");
    const comment = optionalText(p.comment, MAX_LENGTH.comment);
    moveRug(tx, rug, { stage: "scrapped" });
    return { rug: rug.name, comment };
  },

  /** Ковёр готов. Отметку «на стрижке» можно пропустить. Обязательно указать, приклеена ли уже ткань. */
  async "rug.finish"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(isShearing(rug), "wrong_stage");
    must(typeof p.has_backing === "boolean", "choose_backing");
    moveRug(tx, rug, { stage: "ready", ...(p.has_backing ? await glueBacking(tx, p, rug) : {}) });
    return { rug: rug.name, has_backing: p.has_backing };
  },

  /** Приклеить ткань позже: на складе или в продаже. */
  async "rug.back"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && !rug.has_backing, "wrong_stage");
    tx.update("rugs", rug, await glueBacking(tx, p, rug));
    return { rug: rug.name };
  },
};
