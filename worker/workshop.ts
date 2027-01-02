// Рама и полотно на ней: общее для действий с рамами, полотнами и макетами.
import { isEntered } from "../shared/domain";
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

export const rugsOf = (tx: Tx, canvas: CanvasRow) => tx.all("rugs", { canvas_id: canvas.id });

/** Хотя бы за одним ковром полотна ещё числятся мотки. */
export const hasYarnOut = (tx: Tx, canvas: CanvasRow): Promise<boolean> =>
  tx.exists("SELECT 1 FROM skeins WHERE rug_id IN (SELECT id FROM rugs WHERE canvas_id = ?)", canvas.id);

/** За ковром ещё числятся мотки. */
export const hasRugYarnOut = (tx: Tx, rug: RugRow): Promise<boolean> =>
  tx.exists("SELECT 1 FROM skeins WHERE rug_id = ?", rug.id);

/** На ковёр уже списали пряжу или материалы. */
export const isRugUsed = (tx: Tx, rug: RugRow): Promise<boolean> =>
  tx.exists("SELECT 1 FROM yarn_usage WHERE rug_id = ?1 UNION ALL SELECT 1 FROM moves WHERE rug_id = ?1", rug.id);

/** Ковёр уходит из мастерской. Если ткани на нём нет, нужно ответить, приклеили ли её напоследок: потом уже не приклеить.
 *  У ковра без полотна расход не ведём, поэтому и не спрашиваем. */
export const mustAnswerBacking = (rug: RugRow) => !isEntered(rug) && !rug.has_backing;

/** Переводит ковёр на другой этап. Свой статус относился к прежнему этапу, поэтому сбрасывается. */
export const moveRug = (tx: Tx, rug: RugRow, patch: Partial<RugRow>) =>
  tx.update("rugs", rug, { ...patch, status_id: null });

/** Полотно проклеено, но ещё на раме: новых ковров не добавляем. Вес клея при этом могли и не записать. */
export const isGlued = (tx: Tx, canvas: CanvasRow): Promise<boolean> =>
  tx.exists("SELECT 1 FROM rugs WHERE canvas_id = ? AND stage = 'tufted'", canvas.id);

/** Клей на это полотно уже списан: при снятии с рамы второй раз его не спрашиваем. */
export const isGlueWeighed = (tx: Tx, canvas: CanvasRow): Promise<boolean> =>
  tx.exists(
    "SELECT 1 FROM moves v JOIN materials m ON m.id = v.material_id WHERE v.canvas_id = ? AND m.kind = 'glue'",
    canvas.id,
  );

/** Ставит или убирает макет. Где на нём ковры, теперь неизвестно. */
export async function changeMockup(tx: Tx, canvas: CanvasRow, mockup: string | null, isMirrored = false) {
  tx.update("canvases", canvas, { mockup, mockup_mirrored: mockup ? Number(isMirrored) : null });
  for (const rug of await rugsOf(tx, canvas)) if (rug.spots) tx.update("rugs", rug, { spots: null });
}
