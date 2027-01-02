import { ArrowRight, Frame as FrameIcon, Image as ImageIcon } from "lucide-react";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { day } from "../../lib/format";
import { stageColor } from "../../lib/icons";
import { links } from "../../lib/links";
import { activeFrames, canvasOf, isGlued, rugsOf } from "../../lib/stock";

/** Карточки всех рам. Сначала те, на которых идёт работа: от нового полотна к старому.
 *  Пока меню снизу, карточки лежачие, по две в ряд, последняя растягивается до края.
 *  С боковым меню (lg) это квадраты с одним макетом: рама одна, и квадрат занимает свою колонку, рам больше, и они стоят рядом. */
export function FrameCards({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const cards = activeFrames(s)
    .map((frame) => ({ frame, canvas: canvasOf(s, frame) }))
    .sort((a, b) => (b.canvas?.number ?? 0) - (a.canvas?.number ?? 0));
  return (
    <div
      className={`flex flex-wrap gap-2 *:grow *:basis-full @half:gap-4 @half:*:basis-[calc(50%-0.5rem)] lg:grid lg:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] ${className}`}
    >
      {cards.map(({ frame, canvas }) => (
        <FrameCard key={frame.id} frame={frame} canvas={canvas} rugs={rugsOf(s, canvas)} />
      ))}
      {!cards.length && (
        <a
          href={links.frames}
          className="flex items-center gap-3 rounded-3xl border-flow p-4 font-semibold transition hover:border-muted active:scale-[.98] sm:p-5 lg:flex-col lg:items-start lg:justify-center lg:gap-2 lg:p-4"
        >
          <FrameIcon aria-hidden className={`size-5 shrink-0 ${stageColor.tufting}`} />
          <span className="flex-1 lg:flex-none">{t("frames.add")}</span>
          <ArrowRight aria-hidden className="size-6 shrink-0 lg:size-5" />
        </a>
      )}
    </div>
  );
}

/** Что происходит на полотне: дата натяжки, а с коврами — сколько их и проклеены ли они. */
function progress(canvas: Canvas, rugs: Rug[]): string {
  if (!rugs.length) return t("frame.date", { d: day(canvas.stretched_on) });
  return [t("home.monthCount", { n: rugs.length }), isGlued(rugs) && t("home.glued")].filter(Boolean).join(", ");
}

/** Лежачая: слева макет, рядом текст, справа стрелка. Квадратная: только макет, остальное в подсказке и в aria-label.
 *  Нажимается вся. Цветная, если на раме есть полотно. */
type FrameCardProps = { frame: Frame; canvas?: Canvas; rugs: Rug[] };
function FrameCard({ frame, canvas, rugs }: FrameCardProps) {
  const sub = canvas ? "font-semibold text-on-brand" : "text-muted",
    Placeholder = canvas ? ImageIcon : FrameIcon;
  const label = [
    frame.name,
    canvas ? t("home.canvas", { n: canvas.number }) : t("home.free"),
    canvas && progress(canvas, rugs),
    canvas && rugs.length > 0 && t("frame.date", { d: day(canvas.stretched_on) }),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <a
      href={links.frame(frame.id)}
      aria-label={label}
      title={label}
      className={`group flex min-w-0 items-center gap-4 rounded-3xl p-4 transition lg:aspect-square lg:p-3 active:scale-[.98] ${canvas ? "border border-transparent bg-brand bg-brand-flow bg-origin-border text-on-brand hover:brightness-110" : "border-flow hover:border-muted"}`}
    >
      <span className="size-20 shrink-0 lg:size-full">
        {canvas?.mockup ? (
          <img
            src={fileUrl(canvas.mockup)}
            alt=""
            className="size-full rounded-xl object-cover lg:rounded-2xl lg:object-contain"
          />
        ) : (
          <span
            className={`grid size-full place-items-center rounded-xl lg:rounded-2xl ${canvas ? "bg-on-brand/10" : `bg-raised ${stageColor.tufting}`}`}
          >
            <Placeholder aria-hidden className="size-12 lg:size-16" />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1 space-y-0.5 lg:hidden">
        <span className="block break-words text-lg font-semibold leading-snug">{frame.name}</span>
        <span className={`block text-sm ${sub}`}>
          {canvas ? t("home.canvas", { n: canvas.number }) : t("home.free")}
        </span>
        {canvas && <span className={`block text-[13px] ${sub}`}>{progress(canvas, rugs)}</span>}
      </span>
      <span
        aria-hidden
        className={`grid shrink-0 place-items-center transition group-hover:translate-x-1 lg:hidden ${canvas ? "size-10 rounded-full bg-paper text-ink" : ""}`}
      >
        <ArrowRight className="size-6" />
      </span>
    </a>
  );
}
