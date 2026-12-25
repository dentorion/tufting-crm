import { MAX_LENGTH } from "../../shared/domain";
import { must } from "../errors";
import { type Input, int, text } from "../input";
import type { Tx } from "../tx";
import { activeFrame, canvasOnFrame, rugsOf } from "../workshop";
import type { Actions } from "./types";

const MAX_WIDTH_CM = 2_000;
const MAX_LENGTH_CM = 5_000;

async function frameInput(tx: Tx, p: Input, ownId = "") {
  const name = text(p.name, MAX_LENGTH.frameName);
  // Сравниваем здесь, а не в запросе: SQLite не умеет менять регистр кириллицы.
  const { results } = await tx.db
    .prepare("SELECT id, name FROM frames WHERE removed = 0")
    .all<{ id: string; name: string }>();
  must(!results.some((f) => f.id !== ownId && f.name.toLowerCase() === name.toLowerCase()), "frame_name_taken");
  const row = {
    name,
    width_cm: int(p.width_cm, 1, MAX_WIDTH_CM),
    length_cm: int(p.length_cm, 1, MAX_LENGTH_CM),
    work_w_cm: int(p.work_w_cm, 1),
    work_l_cm: int(p.work_l_cm, 1),
  };
  must(row.work_w_cm <= row.width_cm && row.work_l_cm <= row.length_cm, "work_too_big");
  return row;
}

export const frameActions: Actions = {
  async "frame.add"(tx, p) {
    const row = await frameInput(tx, p);
    tx.insert("frames", row);
    return { name: row.name };
  },

  async "frame.edit"(tx, p) {
    const frame = await activeFrame(tx, p.frame_id),
      row = await frameInput(tx, p, frame.id);
    tx.update("frames", frame, row);
    return { name: row.name };
  },

  /** Рама только скрывается: старые полотна должны помнить, на чём их натягивали.
   *  С коврами на полотне раму не удалить. Пустое полотно списывается вместе с ней,
   *  но только то, которое назвали в запросе: canvas_id. */
  async "frame.remove"(tx, p) {
    const frame = await activeFrame(tx, p.frame_id),
      canvas = await canvasOnFrame(tx, frame.id);
    must(!canvas || canvas.id === p.canvas_id, "frame_busy");
    if (canvas) {
      must(!(await rugsOf(tx, canvas)).length, "frame_has_rugs");
      tx.update("canvases", canvas, { stage: "torn" });
    }
    tx.update("frames", frame, { removed: 1 });
    return { name: frame.name, ...(canvas && { number: canvas.number }) };
  },
};
