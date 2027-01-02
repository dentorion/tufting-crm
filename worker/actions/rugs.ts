import { isEntered, isOnFrame, isShearing, MAX_LENGTH, stepOf } from "../../shared/domain";
import { settle } from "../../shared/returns";
import type { CanvasRow, RugRow, SkeinRow } from "../../shared/types";
import { must } from "../errors";
import { bad, type Input, int, optionalInt, optionalText, title, uniqueList, uniqueRecords } from "../input";
import { consume, useYarn } from "../stock";
import type { Tx } from "../tx";
import { hasRugYarnOut, isGlued, isRugUsed, moveRug } from "../workshop";
import type { ActionGroup } from "./types";

const MAX_SKEINS_AT_ONCE = 200;
const MAX_BACKING_W_CM = 2_000;
const MAX_BACKING_L_CM = 5_000;

/** Приклейка антискользящей ткани: сама ткань (или бесплатный обрезок) и палочки.
 *  Банка спрея со склада здесь не уходит: её списывают вручную, когда закончится.
 *  before: ткань приклеили ещё до приложения, склад её не помнит. Так бывает только у ковра без полотна. */
async function glueBacking(tx: Tx, p: Input, rug: RugRow): Promise<Partial<RugRow>> {
  if (p.before === true) {
    must(isEntered(rug), "bad_input");
    return { has_backing: 1 };
  }
  const link = { rug_id: rug.id },
    scrap = p.scrap === true;
  if (!scrap) {
    const area = int(p.backing_w, 1, MAX_BACKING_W_CM) * int(p.backing_l, 1, MAX_BACKING_L_CM);
    await consume(tx, "backing", p.backing_id, area, link);
  }
  if (p.stick_id) await consume(tx, "stick", p.stick_id, int(p.stick_qty, 1), link);
  // Ткань и палочки могли указать заранее. Теперь известен настоящий расход, и указанный посчитался бы второй раз.
  for (const x of await tx.all("rug_usage", { rug_id: rug.id }))
    if (x.kind === "backing" || (x.kind === "stick" && p.stick_id)) await tx.remove("rug_usage", x.id);
  return { has_backing: 1, scrap_backing: scrap ? 1 : 0, backed_at: new Date().toISOString() };
}

/** Вопрос о ткани, когда ковёр готов или уходит: продан, подарен, остаётся дома. Ткань уже есть: не спрашиваем и не списываем. */
export async function lastBacking(tx: Tx, p: Input, rug: RugRow): Promise<Partial<RugRow>> {
  if (rug.has_backing) return {};
  must(typeof p.has_backing === "boolean", "choose_backing");
  return p.has_backing ? glueBacking(tx, p, rug) : {};
}

/** Остаток мотка можно сразу передать другому ковру на том же полотне. */
async function nextRug(tx: Tx, from: RugRow, id: unknown): Promise<string> {
  const to = await tx.get("rugs", id);
  must(to.stage === "tufting" && to.canvas_id === from.canvas_id && to.id !== from.id, "wrong_stage");
  return to.id;
}

/** Мотки одной пряжи и одного полного веса, которые числятся за ковром. */
async function takenSkeins(tx: Tx, rug: RugRow, yarnId: unknown, full_g: number): Promise<SkeinRow[]> {
  if (typeof yarnId !== "string") return bad();
  const skeins = await tx.all("skeins", { rug_id: rug.id, yarn_id: yarnId, full_g, state: "rug" });
  must(skeins.length, "skein_busy");
  return skeins;
}

/** Ковёр отдаёт моток, в котором осталось left граммов: разница ушла в ковёр. to: какому ковру передан остаток. */
function giveBack(tx: Tx, rug: RugRow, s: SkeinRow, left: number, to: string | null = null) {
  const rug_id = left ? to : null;
  if (left < s.weight_g) useYarn(tx, s, s.weight_g - left, rug.id);
  tx.update("skeins", s, { weight_g: left, state: !left ? "used" : rug_id ? "rug" : "shelf", rug_id });
}

const leftovers = (v: unknown): number[] =>
  Array.isArray(v) && v.length <= MAX_SKEINS_AT_ONCE ? v.map((grams) => int(grams, 1)) : bad();

/** Название и габариты ковра без полотна. Размер могут и не помнить. */
export function enteredInput(p: Input) {
  const size = { width_cm: optionalInt(p.width_cm, 1), length_cm: optionalInt(p.length_cm, 1) };
  must((size.width_cm === null) === (size.length_cm === null), "half_size");
  return { name: title(p.name, MAX_LENGTH.name), ...size };
}

/** Название и габариты с экрана. Пока ковёр на раме, он обязан помещаться в рабочую зону, хоть бы и повёрнутым. */
export function rugInput(p: Input, canvas: CanvasRow) {
  const name = title(p.name, MAX_LENGTH.name),
    width_cm = int(p.width_cm, 1),
    length_cm = int(p.length_cm, 1);
  const fits = (w: number, l: number) => w <= canvas.work_w_cm && l <= canvas.work_l_cm;
  must(!isOnFrame(canvas) || fits(width_cm, length_cm) || fits(length_cm, width_cm), "rug_too_big");
  return { name, width_cm, length_cm };
}

/** Площадь внутри габаритов. null: считать по ним. */
export function areaInput(p: Input, size: { width_cm: number | null; length_cm: number | null }) {
  const area_cm2 = p.area_cm2 === null ? null : int(p.area_cm2, 1);
  must(area_cm2 === null || area_cm2 <= size.width_cm! * size.length_cm!, "area_too_big");
  return { area_cm2 };
}

export const rugActions = {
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
    must(isOnFrame(c), "wrong_stage");
    must(!(await isGlued(tx, c)), "already_glued");
    const row = rugInput(p, c);
    tx.insert("rugs", { canvas_id: c.id, ...row, stage: "tufting" });
    return { rug: row.name, number: c.number };
  },

  /** Уже списанные материалы правка не пересчитывает. */
  async "rug.edit"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id),
      row = isEntered(rug) ? enteredInput(p) : rugInput(p, await tx.get("canvases", rug.canvas_id));
    // Экран, открытый до появления площади, её не присылает: тогда она прежняя.
    const area = isEntered(rug)
      ? {}
      : areaInput({ area_cm2: p.area_cm2 === undefined ? rug.area_cm2 : p.area_cm2 }, row);
    tx.update("rugs", rug, { ...row, ...area });
    const isAreaNew = "area_cm2" in area && area.area_cm2 !== rug.area_cm2;
    return { rug: row.name, from: rug.name, w: row.width_cm, l: row.length_cm, ...(isAreaNew && area) };
  },

  /** Удалить можно ковёр, который вписали и ещё не начали: иначе расход остался бы без ковра.
   *  У внесённого без полотна расхода нет, он удаляется всегда, вместе с ценами, продажами и указанным расходом. */
  async "rug.remove"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must((isEntered(rug) || rug.stage === "tufting") && !(await isRugUsed(tx, rug)), "rug_used");
    must(!(await hasRugYarnOut(tx, rug)), "rug_has_yarn");
    // Деньги за рекламу уже заплачены: запись остаётся, вместо ковра в ней его название.
    for (const ad of await tx.all("ads", { rug_id: rug.id }))
      tx.update("ads", ad, { rug_id: null, rug_name: rug.name });
    for (const x of await tx.all("listings", { rug_id: rug.id })) await tx.remove("listings", x.id);
    for (const x of await tx.all("sales", { rug_id: rug.id })) await tx.remove("sales", x.id);
    for (const x of await tx.all("rug_usage", { rug_id: rug.id })) await tx.remove("rug_usage", x.id);
    await tx.setPhoto(rug.id, null);
    await tx.remove("rugs", rug.id);
    return { rug: rug.name };
  },

  async "rug.photo_remove"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(await tx.setPhoto(rug.id, null), "not_found");
    return { rug: rug.name };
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
    const list = uniqueRecords(p.skeins, MAX_SKEINS_AT_ONCE, (x) => x.skein_id);
    let used = 0;
    for (const x of list) {
      const s = await tx.get("skeins", x.skein_id),
        left = int(x.weight_g, 0);
      must(s.state === "rug" && s.rug_id === rug.id, "skein_busy");
      must(left <= s.weight_g, "weight_too_big");
      giveBack(tx, rug, s, left);
      used += s.weight_g - left;
    }
    return { rug: rug.name, count: list.length, grams: used };
  },

  /** Сдача пряжи. По каждой пряже и весу мотка: сколько целых мотков вернулось и сколько весят остатки. Всё, что не вернулось, ушло в ковёр. */
  async "skein.return"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    const yarns = uniqueRecords(p.yarns, MAX_SKEINS_AT_ONCE, (x) => `${x.yarn_id} ${x.full_g}`);
    let count = 0,
      grams = 0;
    for (const y of yarns) {
      const taken = await takenSkeins(tx, rug, y.yarn_id, int(y.full_g, 1)),
        result = settle(taken, int(y.whole, 0), leftovers(y.left));
      must(result.error === undefined, result.error!);
      const to = y.to_rug_id ? await nextRug(tx, rug, y.to_rug_id) : null;
      for (const s of taken) giveBack(tx, rug, s, result.left.get(s.id)!, to);
      count += taken.length;
      grams += result.used;
    }
    return { rug: rug.name, count, grams };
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

  /** Ковёр готов. Отметку «на стрижке» можно пропустить. Обязательно указать, приклеена ли ткань, если её ещё не было. */
  async "rug.finish"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(isShearing(rug), "wrong_stage");
    const backed = await lastBacking(tx, p, rug);
    moveRug(tx, rug, { stage: "ready", ...backed });
    return { rug: rug.name, has_backing: !!(rug.has_backing || backed.has_backing) };
  },

  /** Приклеить ткань позже: на складе или в продаже. */
  async "rug.back"(tx, p) {
    const rug = await tx.get("rugs", p.rug_id);
    must(rug.stage === "ready" && !rug.has_backing, "wrong_stage");
    tx.update("rugs", rug, await glueBacking(tx, p, rug));
    return { rug: rug.name };
  },
} satisfies ActionGroup;
