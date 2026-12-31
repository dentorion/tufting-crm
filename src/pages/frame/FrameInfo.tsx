import { Frame as FrameIcon, Trash2, TriangleAlert, Unlink } from "lucide-react";
import { useState } from "react";
import { rugArea } from "../../../shared/costs";
import { sumOf } from "../../../shared/sum";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { area, day } from "../../lib/format";
import { rugsOf, withYarnOut } from "../../lib/stock";
import { Card, Menu, Muted, Note, Sheet } from "../../ui";
import { CanvasSteps } from "./CanvasSteps";
import { RemoveFrame } from "./FramesSheet";
import { Mockup } from "./Mockup";
import { YarnOutSheet } from "./YarnCheck";

type FrameInfoProps = { frame: Frame; canvas?: Canvas; onUnframed: (canvasId: string) => void };
/** Рама, полотно на ней и общие шаги полотна. На телефоне это шапка, на компьютере колонка, которая не уезжает. */
export function FrameInfo({ frame, canvas, onUnframed }: FrameInfoProps) {
  const rugs = rugsOf(useApp().s, canvas);
  const [open, setOpen] = useState<"tear" | "remove" | null>(null);
  // У полотна свой размер: раму могли изменить после натяжки.
  const { width_cm: w, length_cm: l, work_w_cm: work_w, work_l_cm: work_l } = canvas ?? frame;
  const taken = sumOf(rugs, rugArea);
  const close = () => setOpen(null);
  return (
    // На невысоком экране карточка прокручивается вместе со страницей, иначе её низ был бы не виден.
    <Card className="space-y-4 lg:top-8 lg:[@media(min-height:52rem)]:sticky">
      <div className="flex gap-4 lg:block lg:space-y-4">
        {canvas ? (
          <Mockup canvas={canvas} />
        ) : (
          <span
            aria-hidden
            className="grid size-20 shrink-0 place-items-center rounded-xl bg-raised text-muted lg:h-40 lg:w-full"
          >
            <FrameIcon className="size-7" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1">
            <h2 className="min-w-0 flex-1 line-clamp-2 break-words text-lg font-semibold leading-snug lg:line-clamp-none lg:text-xl">
              {frame.name}
            </h2>
            <Menu
              label={`${t("frame.more")}: ${frame.name}`}
              items={[
                ...(canvas
                  ? [{ icon: Unlink, label: t("frame.tear"), danger: true, onClick: () => setOpen("tear") }]
                  : []),
                ...(rugs.length
                  ? []
                  : [{ icon: Trash2, label: t("frames.removeThis"), danger: true, onClick: () => setOpen("remove") }]),
              ]}
            />
          </div>
          <Muted>{canvas ? t("home.canvas", { n: canvas.number }) : t("home.free")}</Muted>
          {canvas && <Muted>{t("frame.date", { d: day(canvas.stretched_on) })}</Muted>}
          <Muted>{t("frame.size", { w, l })}</Muted>
          <Muted>{t("frame.work", { w: work_w, l: work_l })}</Muted>
          {rugs.length > 0 && (
            <Muted>
              {t("frame.occupied", {
                about: rugs.some((r) => r.area_cm2 === null) ? "≈ " : "",
                a: area(taken),
                n: Math.round((taken / (work_w * work_l)) * 100),
              })}
            </Muted>
          )}
        </div>
      </div>
      {canvas && rugs.length > 0 && (
        <CanvasSteps frame={frame} canvas={canvas} rugs={rugs} onUnframed={() => onUnframed(canvas.id)} />
      )}
      {open === "tear" && canvas && <TearSheet canvas={canvas} rugs={rugs} onClose={close} />}
      {open === "remove" && <RemoveFrame frame={frame} onClose={close} />}
    </Card>
  );
}

function TearSheet({ canvas, rugs, onClose }: { canvas: Canvas; rugs: Rug[]; onClose: () => void }) {
  const { s, act } = useApp();
  const out = withYarnOut(s, rugs);
  if (out.length) return <YarnOutSheet icon={Unlink} title={t("frame.tear")} rugs={out} onClose={onClose} />;
  return (
    <Sheet
      danger
      icon={Unlink}
      submitIcon={Trash2}
      title={t("frame.tear")}
      submit={t("frame.tearSubmit")}
      onClose={onClose}
      onSubmit={() => act("canvas.tear", { canvas_id: canvas.id })}
    >
      <Note danger icon={TriangleAlert}>
        {t("frame.tearHint", { n: rugs.length })}
      </Note>
    </Sheet>
  );
}
