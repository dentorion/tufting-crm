import { isOnFrame } from "../../shared/domain";
import type { CanvasRow, RugRow } from "../../shared/types";
import { must } from "../errors";
import { spendGlue } from "../glue";
import { date, int } from "../input";
import { consume } from "../stock";
import type { Tx } from "../tx";
import { activeFrame, canvasOnFrame, isGlued, moveRug, rugsOf } from "../workshop";
import type { Actions } from "./types";

const MAX_CANVAS_NUMBER = 1_000_000;

/** Ковры полотна, которое пора клеить: все набиты, пряжа сдана. */
async function tuftedRugs(tx: Tx, canvas: CanvasRow): Promise<RugRow[]> {
  must(isOnFrame(canvas), "wrong_stage");
  const rugs = await rugsOf(tx, canvas);
  must(rugs.length && rugs.every((r) => r.stage === "tufted"), "rugs_not_tufted");
  return rugs;
}

export const canvasActions: Actions = {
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
    tx.update("canvases", canvas, { mockup: null });
    return { number: canvas.number };
  },

  /** Записать клей сразу после нанесения. Полотно ещё сохнет на раме, ковры остаются на своём этапе. */
  async "canvas.glue"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id);
    await tuftedRugs(tx, canvas);
    must(!(await isGlued(tx, canvas)), "glue_recorded");
    return { number: canvas.number, grams: await spendGlue(tx, p.cans, canvas.id) };
  },

  /** Проклеено и снято с рамы: ковры ждут стрижку, рама свободна. Клей спрашиваем, только если его не записали раньше. */
  async "canvas.unframe"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id),
      rugs = await tuftedRugs(tx, canvas);
    let grams = 0;
    if (await isGlued(tx, canvas)) must(!p.cans, "glue_recorded");
    else grams = await spendGlue(tx, p.cans, canvas.id);
    tx.update("canvases", canvas, { stage: "glued" });
    for (const r of rugs) moveRug(tx, r, { stage: "wait_shear" });
    return { number: canvas.number, count: rugs.length, ...(grams && { grams }) };
  },

  /** Полотно порвалось: списывается со всеми коврами, рама освобождается. Взятую пряжу сначала возвращают. */
  async "canvas.tear"(tx, p) {
    const canvas = await tx.get("canvases", p.canvas_id);
    must(isOnFrame(canvas), "wrong_stage");
    const taken = "SELECT 1 FROM skeins WHERE rug_id IN (SELECT id FROM rugs WHERE canvas_id = ?)";
    must(!(await tx.exists(taken, canvas.id)), "return_yarn_all");
    const rugs = await rugsOf(tx, canvas);
    tx.update("canvases", canvas, { stage: "torn" });
    for (const r of rugs) moveRug(tx, r, { stage: "scrapped" });
    return { number: canvas.number, count: rugs.length };
  },
};
