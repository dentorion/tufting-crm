import { PaintBucket } from "lucide-react";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { isGlued, stepName, withYarnOut } from "../../lib/stock";
import { Note, Sheet } from "../../ui";
import { GlueCans, useGlue } from "./GlueCans";
import { NeverYarn, YarnOutSheet } from "./YarnCheck";

/** Как называется запись клея: проклейка, забытый вес или второй слой. */
export const glueLabel = (canvas: Canvas, glued: boolean) => {
  if (!glued) return "frame.glue";
  return canvas.glue_g ? "frame.glueMore" : "frame.glueWeigh";
};

/** Полотно проклеено. Потом в этом же окне дописывают вес клея или прибавляют второй слой. */
export function GlueSheet({ canvas, rugs, onClose }: { canvas: Canvas; rugs: Rug[]; onClose: () => void }) {
  const { s, act } = useApp();
  const glue = useGlue();
  const glued = isGlued(rugs),
    out = withYarnOut(s, rugs),
    look = { icon: PaintBucket, title: t(glueLabel(canvas, glued)), onClose };
  if (out.length) return <YarnOutSheet {...look} rugs={out} />;
  const hint = () => {
    if (!glued) return t("frame.glueHint", { step: stepName(s, "tufted") });
    return canvas.glue_g ? t("frame.glueMoreHint", { g: grams(canvas.glue_g) }) : t("frame.glueWeighHint");
  };
  const save = () => act("canvas.glue", { canvas_id: canvas.id, ...glue.params() });
  return (
    <Sheet {...look} onSubmit={glue.ready ? save : undefined}>
      <Note>{hint()}</Note>
      {!glued && <NeverYarn rugs={rugs} />}
      <GlueCans glue={glue} skipHint={glued ? undefined : t("frame.noWeightLater")} />
    </Sheet>
  );
}
