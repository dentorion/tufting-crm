import { ArrowRight, Frame as FrameIcon, Image as ImageIcon } from "lucide-react";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { day } from "../../lib/format";
import { stageColor } from "../../lib/icons";
import { links } from "../../lib/links";
import { activeFrames, canvasOf, isGlued, rugsOf } from "../../lib/stock";

/** Карточки всех рам. Сначала те, на которых идёт работа: от нового полотна к старому.
 *  В ряду их не больше трёх, последние растягиваются до края. Две и четыре рамы стоят парами.
 *  Три в ряд помещаются там, где есть боковое меню (lg). Там же карточка стоячая: макет сверху, текст под ним. */
export function FrameCards({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const cards = activeFrames(s)
    .map((frame) => ({ frame, canvas: canvasOf(s, frame) }))
    .sort((a, b) => (b.canvas?.number ?? 0) - (a.canvas?.number ?? 0));
  const inPairs = cards.length === 2 || cards.length === 4;
  return (
    <div
      className={`flex flex-wrap gap-2 *:grow *:basis-full @half:gap-4 @half:*:basis-[calc(50%-0.5rem)] ${inPairs ? "" : "lg:*:basis-[calc((100%-2rem)/3-0.1px)]!"} ${className}`}
    >
      {cards.map(({ frame, canvas }) => (
        <FrameCard key={frame.id} frame={frame} canvas={canvas} rugs={rugsOf(s, canvas)} />
      ))}
      {!cards.length && (
        <a
          href={links.frames}
          className="flex items-center gap-3 rounded-3xl border-flow p-4 font-semibold transition hover:border-muted active:scale-[.98] sm:p-5"
        >
          <FrameIcon aria-hidden className={`size-5 shrink-0 ${stageColor.tufting}`} />
          <span className="flex-1">{t("frames.add")}</span>
          <ArrowRight aria-hidden className="size-6 shrink-0" />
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

const PICTURE = "size-20 shrink-0 rounded-xl lg:ml-[calc(50%-3rem)] lg:size-24 lg:rounded-2xl";

/** Слева макет, рядом текст, справа стрелка. У стоячей макет посередине, а текст начинается чуть правее его края.
 *  Нажимается вся. Цветная, если на раме есть полотно. */
type FrameCardProps = { frame: Frame; canvas?: Canvas; rugs: Rug[] };
function FrameCard({ frame, canvas, rugs }: FrameCardProps) {
  const sub = canvas ? "font-semibold text-on-brand" : "text-muted",
    Placeholder = canvas ? ImageIcon : FrameIcon;
  return (
    <a
      href={links.frame(frame.id)}
      className={`group flex min-w-0 items-center gap-4 lg:flex-col lg:items-stretch lg:justify-center lg:gap-3 rounded-3xl p-4 transition active:scale-[.98] ${canvas ? "border border-transparent bg-brand bg-brand-flow bg-origin-border text-on-brand hover:brightness-110" : "border-flow hover:border-muted"}`}
    >
      {canvas?.mockup ? (
        <img src={fileUrl(canvas.mockup)} alt={t("mockup.title")} className={`${PICTURE} object-cover`} />
      ) : (
        <span
          aria-hidden
          className={`grid place-items-center ${PICTURE} ${canvas ? "bg-on-brand/10" : `bg-raised ${stageColor.tufting}`}`}
        >
          <Placeholder className="size-12 lg:size-16" />
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-0.5 lg:ml-[calc(50%-2.75rem)] lg:flex-none">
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
