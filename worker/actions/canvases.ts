import { isOnFrame } from "../../shared/domain";
import {
  MAX_MOCKUP_COLORS,
  MAX_SPOTS,
  type MockupColor,
  type SpotMark,
  WHOLE_PICTURE,
  WHOLE_SHARE,
  WHOLE_SIDE,
} from "../../shared/mockup";
import { normCost } from "../../shared/norms";
import type { CanvasRow, RugRow } from "../../shared/types";
import { must } from "../errors";
import { spendGlue } from "../glue";
import { type Input, date, hexColor, int, uniqueRecords } from "../input";
import { consume, goodsOf } from "../stock";
import type { Tx } from "../tx";
import {
  activeFrame,
  canvasOnFrame,
  changeMockup,
  hasYarnOut,
  isGlued,
  isGlueWeighed,
  moveRug,
  rugsOf,
} from "../workshop";
import { areaInput, rugInput } from "./rugs";
import type { ActionGroup } from "./types";

const MAX_CANVAS_NUMBER = 1_000_000;
const MAX_RUGS_ON_CANVAS = 100;

/** Ковры полотна, которое можно клеить и снимать: оно на раме, а вся пряжа сдана. */
async function finishedRugs(tx: Tx, canvas: CanvasRow): Promise<RugRow[]> {
  must(isOnFrame(canvas), "wrong_stage");
  const rugs = await rugsOf(tx, canvas);
  must(rugs.length, "no_rugs");
  must(!(await hasYarnOut(tx, canvas)), "return_yarn_all");
  return rugs;
}

/** Списывает клей по весу банок. Без веса можно, только если человек прямо так и сказал: no_weight. */
async function glueWeight(tx: Tx, p: Input, canvas: CanvasRow): Promise<number> {
  if (p.no_weight !== true) return spendGlue(tx, p.cans, canvas.id);
  must(!p.cans, "bad_input");
  return 0;
}

/** Цвета ковра с макета. Их может не быть: тогда прежние, с другого макета, тоже не подходят. */
function colorsInput(v: unknown): string | null {
  if (v === undefined) return null;
  const colors = uniqueRecords(v, MAX_MOCKUP_COLORS, (x) => x.hex).map((x): MockupColor => ({
    hex: hexColor(x.hex),
    share: int(x.share, 1, WHOLE_SHARE),
  }));
  return JSON.stringify(colors);
}
/** Где ковёр на макете. */
function spotsInput(v: unknown): string | null {
  if (v === undefined) return null;
  const spots = uniqueRecords(v, MAX_SPOTS, ({ x, y }) => `${x} ${y}`).map(({ x, y, size }): SpotMark => ({
    x: int(x, 0, WHOLE_SIDE),
    y: int(y, 0, WHOLE_SIDE),
    size: int(size, 1, WHOLE_PICTURE),
  }));
  return JSON.stringify(spots);
}

/** Закупки и нормы: по ним закрепляем стоимость, когда полотно снимают с рамы. */
const pricedGoods = async (tx: Tx) => ({ ...(await goodsOf(tx)), rug_norms: await tx.all("rug_norms") });

export const canvasActions = {
  async "canvas.stretch"(tx, p) {
    must(p.frame_id, "no_frame");
    const frame = await activeFrame(tx, p.frame_id);
    must(!(await canvasOnFrame(tx, frame.id)), "canvas_active");
    const number = int(p.number, 1, MAX_CANVAS_NUMBER);
    must(!(await tx.exists("SELECT 1 FROM canvases WHERE number = ?", number)), "number_taken");
    const canvas_id = tx.insert("canvases", {
      number,
      stretched_on: date(p.date),
      width_cm: frame.width_cm,
      length_cm: frame.length_cm,
      work_w_cm: frame.work_w_cm,
      work_l_cm: frame.work_l_cm,
      stage: "tufting",
      frame_id: frame.id,
    });
    await consume(tx, "canvas", p.material_id, frame.width_cm * frame.length_cm, { canvas_id });
    return { number, frame: frame.name };
  },

  async "canvas.mockup_remove"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id);
    must(canvas.mockup, "not_found");
    await changeMockup(tx, canvas, null);
    return { number: canvas.number };
  },

  /** Ковры, найденные на макете: размеры и площадь. С rug_id это ковёр, который уже есть, без него новый.
   *  Ковры полотна, которых в списке нет, не меняются. */
  async "canvas.areas"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id);
    must(isOnFrame(canvas), "wrong_stage");
    let n = 0;
    const found = uniqueRecords(p.rugs, MAX_RUGS_ON_CANVAS, (x) => x.rug_id ?? `новый ${n++}`),
      rugs = await rugsOf(tx, canvas),
      canAdd = !(await isGlued(tx, canvas));
    for (const x of found) {
      const rug = x.rug_id ? rugs.find((r) => r.id === x.rug_id) : null;
      must(rug !== undefined, "not_found");
      must(rug || canAdd, "already_glued");
      const row = rugInput({ ...x, name: rug?.name ?? x.name }, canvas),
        patch = {
          width_cm: row.width_cm,
          length_cm: row.length_cm,
          ...areaInput(x, row),
          colors: colorsInput(x.colors),
          spots: spotsInput(x.spots),
        };
      must(patch.area_cm2, "bad_input");
      if (rug) tx.update("rugs", rug, patch);
      else tx.insert("rugs", { canvas_id: canvas.id, name: row.name, ...patch, stage: "tufting" });
    }
    return { number: canvas.number, count: found.length };
  },

  /** Полотно проклеено: ковры становятся проклеенными, полотно ещё сохнет на раме. Вес клея можно дописать позже.
   *  Второй слой или вторую банку записывают так же, расход прибавляется. */
  async "canvas.glue"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id),
      rugs = await finishedRugs(tx, canvas),
      more = await isGlued(tx, canvas);
    must(!more || p.no_weight !== true, "already_glued");
    const grams = await glueWeight(tx, p, canvas);
    for (const r of rugs) if (r.stage === "tufting") moveRug(tx, r, { stage: "tufted" });
    return { number: canvas.number, ...(grams && { grams }), ...(more && { more }) };
  },

  /** Проклеено и снято с рамы: ковры ждут стрижку, рама свободна. Отдельно отмечать проклейку перед этим не обязательно.
   *  Вес клея спрашиваем, только если его не записали раньше. */
  async "canvas.unframe"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id),
      rugs = await finishedRugs(tx, canvas),
      weighed = await isGlueWeighed(tx, canvas);
    must(!weighed || (!p.cans && !p.no_weight), "glue_recorded");
    const grams = weighed ? 0 : await glueWeight(tx, p, canvas),
      goods = await pricedGoods(tx);
    tx.update("canvases", canvas, {
      stage: "glued",
      glue_cost: weighed || grams ? null : normCost(goods, "glue"),
      spray_cost: normCost(goods, "spray"),
    });
    for (const r of rugs) moveRug(tx, r, { stage: "wait_shear" });
    return {
      number: canvas.number,
      count: rugs.length,
      ...(grams && { grams }),
      ...(!weighed && !grams && { no_weight: true }),
    };
  },

  /** Полотно порвалось: списывается со всеми коврами, рама освобождается. Взятую пряжу сначала возвращают. */
  async "canvas.tear"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id);
    must(isOnFrame(canvas), "wrong_stage");
    must(!(await hasYarnOut(tx, canvas)), "return_yarn_all");
    const rugs = await rugsOf(tx, canvas);
    tx.update("canvases", canvas, { stage: "torn", spray_cost: normCost(await pricedGoods(tx), "spray") });
    for (const r of rugs) moveRug(tx, r, { stage: "scrapped" });
    return { number: canvas.number, count: rugs.length };
  },
} satisfies ActionGroup;
