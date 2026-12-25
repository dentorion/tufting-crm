import { PaintBucket, Unlink2 } from "lucide-react";
import { useState } from "react";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { grams } from "../../lib/format";
import { Button, Muted } from "../../ui";
import { GlueSheet } from "./GlueSheet";

/** Проклейка, общая для всего полотна. Клей можно записать сразу, а снять полотно с рамы, когда высохнет. */
export function CanvasSteps({ canvas, rugs }: { canvas: Canvas; rugs: Rug[] }) {
  const [open, setOpen] = useState<"glue" | "unframe" | null>(null);
  const tufted = rugs.filter((r) => r.stage === "tufted").length,
    ready = tufted === rugs.length;
  const hint = canvas.glue_g
    ? t("frame.glueDone", { g: grams(canvas.glue_g) })
    : ready
      ? t("frame.readyGlue")
      : t("frame.waitTufted", { n: tufted, all: rugs.length });
  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div>
        <h3 className="font-semibold">{t("frame.whole")}</h3>
        <Muted>{hint}</Muted>
      </div>
      {ready && (
        <>
          {!canvas.glue_g && (
            <Button icon={PaintBucket} className="w-full" onClick={() => setOpen("glue")}>
              {t("frame.glue")}
            </Button>
          )}
          <Button primary icon={Unlink2} className="w-full" onClick={() => setOpen("unframe")}>
            {t("frame.unframe")}
          </Button>
        </>
      )}
      {open && <GlueSheet canvas={canvas} unframe={open === "unframe"} onClose={() => setOpen(null)} />}
    </div>
  );
}
