import { PaintBucket, Unlink2 } from "lucide-react";
import { useState } from "react";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { isGlued, yarnProgress } from "../../lib/stock";
import { Button, Muted } from "../../ui";
import { glueLabel, GlueSheet } from "./GlueSheet";
import { UnframeSheet } from "./UnframeSheet";

type CanvasStepsProps = { frame: Frame; canvas: Canvas; rugs: Rug[]; onUnframed: () => void };
/** Проклейка, общая для всего полотна. Её можно отметить сразу, а снять полотно с рамы, когда высохнет. */
export function CanvasSteps({ frame, canvas, rugs, onUnframed }: CanvasStepsProps) {
  const { s } = useApp();
  const [open, setOpen] = useState<"glue" | "unframe" | null>(null);
  const glued = isGlued(rugs),
    { inWork, untouched } = yarnProgress(s, rugs);
  const hint = () => {
    if (canvas.glue_g) return t("frame.glueDone", { g: grams(canvas.glue_g) });
    if (glued) return t("frame.glueUnweighed");
    if (inWork) return t("frame.waitYarn", { n: inWork });
    if (untouched === rugs.length) return t("frame.yarnNone");
    return untouched ? t("frame.yarnPart", { n: untouched, all: rugs.length }) : t("frame.readyGlue");
  };
  const close = () => setOpen(null);
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div>
        <h3 className="font-semibold">{t("frame.whole")}</h3>
        <Muted>{hint()}</Muted>
      </div>
      <Button icon={PaintBucket} className="w-full" onClick={() => setOpen("glue")}>
        {t(glueLabel(canvas, glued))}
      </Button>
      <Button primary={glued} icon={Unlink2} className="w-full" onClick={() => setOpen("unframe")}>
        {t("frame.unframe")}
      </Button>
      {open === "glue" && <GlueSheet canvas={canvas} rugs={rugs} onClose={close} />}
      {open === "unframe" && (
        <UnframeSheet frame={frame} canvas={canvas} rugs={rugs} onDone={onUnframed} onClose={close} />
      )}
    </div>
  );
}
