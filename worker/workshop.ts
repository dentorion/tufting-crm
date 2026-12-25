// Рама и полотно на ней: общее для действий с рамами, полотнами и макетами.
import type { CanvasRow, Frame, RugRow } from "../shared/types";
import { must } from "./errors";
import type { Tx } from "./tx";

/** Рама, которую ещё не удалили. */
export async function activeFrame(tx: Tx, id: unknown): Promise<Frame> {
  const frame = await tx.get("frames", id);
  must(!frame.removed, "not_found");
  return frame;
}

export const canvasOnFrame = (tx: Tx, frameId: string) =>
  tx.db.prepare("SELECT * FROM canvases WHERE frame_id = ? AND stage = 'tufting'").bind(frameId).first<CanvasRow>();

export async function rugsOf(tx: Tx, canvas: CanvasRow): Promise<RugRow[]> {
  const { results } = await tx.db.prepare("SELECT * FROM rugs WHERE canvas_id = ?").bind(canvas.id).all<RugRow>();
  return results;
}

/** Переводит ковёр на другой этап. Свой статус относился к прежнему этапу, поэтому сбрасывается. */
export const moveRug = (tx: Tx, rug: RugRow, patch: Partial<RugRow>) =>
  tx.update("rugs", rug, { ...patch, status_id: null });

/** Клей на это полотно уже записан: второй раз его не списываем, новых ковров не добавляем. */
export const isGlued = (tx: Tx, canvas: CanvasRow): Promise<boolean> =>
  tx.exists(
    "SELECT 1 FROM moves v JOIN materials m ON m.id = v.material_id WHERE v.canvas_id = ? AND m.kind = 'glue'",
    canvas.id,
  );
