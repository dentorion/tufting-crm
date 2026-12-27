import { ArrowRight, Frame as FrameIcon, Image as ImageIcon } from "lucide-react";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { day } from "../../lib/format";
import { links } from "../../lib/links";
import { activeFrames, canvasOf, isGlued, rugsOf } from "../../lib/stock";

/** Карточки всех рам. Сначала те, на которых идёт работа: от нового полотна к старому. */
export function FrameCards() {
  const { s } = useApp();
  const cards = activeFrames(s)
    .map((frame) => ({ frame, canvas: canvasOf(s, frame) }))
    .sort((a, b) => (b.canvas?.number ?? 0) - (a.canvas?.number ?? 0));
  // Два ряда на широком экране растянуты по высоте соседней колонки, поэтому картинка в них крупнее.
  const tall = cards.length > 2 && cards.length <= 4;
  return (
    <div className="grid h-full auto-rows-fr gap-2 @half:gap-4 @wide:grid-cols-2 @wide:*:last:odd:col-span-2">
      {cards.map(({ frame, canvas }) => (
        <FrameCard key={frame.id} frame={frame} canvas={canvas} rugs={rugsOf(s, canvas)} tall={tall} />
      ))}
      {!cards.length && (
        <a
          href={links.frames}
          className="flex items-center gap-3 rounded-3xl border border-line bg-surface p-4 font-semibold transition hover:border-muted active:scale-[.98] sm:p-5"
        >
          <FrameIcon aria-hidden className="size-5 shrink-0 text-muted" />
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

/** Слева макет, рядом текст, справа стрелка. Нажимается вся. Цветная, если на раме есть полотно. */
type FrameCardProps = { frame: Frame; canvas?: Canvas; rugs: Rug[]; tall: boolean };
function FrameCard({ frame, canvas, rugs, tall }: FrameCardProps) {
  const sub = canvas ? "text-on-brand" : "text-muted",
    Placeholder = canvas ? ImageIcon : FrameIcon,
    pictureSize = tall
      ? "size-20 @half:size-16 @wide:size-24 @min-[63rem]:size-28"
      : "size-20 @half:size-16 @wide:size-20";
  return (
    <a
      href={links.frame(frame.id)}
      className={`group flex min-w-0 items-center gap-4 rounded-3xl border p-4 transition active:scale-[.98] ${canvas ? "border-transparent bg-brand text-on-brand hover:brightness-110" : "border-line bg-surface hover:border-muted"}`}
    >
      {canvas?.mockup ? (
        <img
          src={fileUrl(canvas.mockup)}
          alt={t("mockup.title")}
          className={`${pictureSize} shrink-0 rounded-xl object-cover`}
        />
      ) : (
        <span
          aria-hidden
          className={`grid ${pictureSize} shrink-0 place-items-center rounded-xl ${canvas ? "bg-on-brand/10" : "bg-raised text-muted"}`}
        >
          <Placeholder className="size-7" />
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center gap-2 text-lg font-semibold leading-snug">
          <FrameIcon aria-hidden className="size-[18px] shrink-0" />
          <span className="truncate">{frame.name}</span>
        </span>
        <span className={`block truncate text-sm ${sub}`}>
          {canvas ? t("home.canvas", { n: canvas.number }) : t("home.free")}
        </span>
        {canvas && <span className={`block truncate text-[13px] ${sub}`}>{progress(canvas, rugs)}</span>}
      </span>
      <ArrowRight aria-hidden className="size-6 shrink-0 transition group-hover:translate-x-1" />
    </a>
  );
}
