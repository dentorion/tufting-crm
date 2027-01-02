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
 *  Три в ряд помещаются там, где есть боковое меню (lg). Там же карточка стоячая: крупный макет, под ним одна строка. */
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
        <FrameCard key={frame.id} frame={frame} canvas={canvas} rugs={rugsOf(s, canvas)} isOnly={cards.length === 1} />
      ))}
      {!cards.length && (
        <a
          href={links.frames}
          className="flex items-center gap-3 rounded-3xl border-flow p-4 font-semibold transition hover:border-muted active:scale-[.98] sm:p-5 lg:gap-2 lg:p-4"
        >
          <FrameIcon aria-hidden className={`size-5 shrink-0 ${stageColor.tufting}`} />
          <span className="flex-1">{t("frames.add")}</span>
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

/** У лежачей карточки макет небольшой, у стоячей это квадрат во всё свободное место. Высоту карточке он не задаёт, только наименьшую. */
const PICTURE = "size-20 shrink-0 place-items-center lg:grid lg:h-auto lg:w-full lg:grow lg:[container-type:size]";
const SQUARE = "size-full rounded-xl lg:size-[min(100cqw,100cqh)] lg:rounded-2xl";

/** Лежачая: слева макет, рядом текст, справа стрелка. Стоячая: макет и одна строка под ним, остальное слышно из aria-label.
 *  Нажимается вся. Цветная, если на раме есть полотно. isOnly: рама одна, и её имя в стоячей карточке не нужно. */
type FrameCardProps = { frame: Frame; canvas?: Canvas; rugs: Rug[]; isOnly: boolean };
function FrameCard({ frame, canvas, rugs, isOnly }: FrameCardProps) {
  const sub = canvas ? "font-semibold text-on-brand" : "text-muted",
    Placeholder = canvas ? ImageIcon : FrameIcon;
  const label = [
    frame.name,
    canvas ? t("home.canvas", { n: canvas.number }) : t("home.free"),
    canvas && progress(canvas, rugs),
    canvas && rugs.length > 0 && t("frame.date", { d: day(canvas.stretched_on) }),
  ];
  return (
    <a
      href={links.frame(frame.id)}
      aria-label={label.filter(Boolean).join(", ")}
      className={`group flex min-w-0 items-center gap-4 lg:flex-col lg:items-stretch lg:gap-2 rounded-3xl p-4 transition active:scale-[.98] ${canvas ? "border border-transparent bg-brand bg-brand-flow bg-origin-border text-on-brand hover:brightness-110" : "border-flow hover:border-muted"}`}
    >
      <span className={`${PICTURE} ${isOnly ? "lg:min-h-36" : "lg:min-h-32"}`}>
        {canvas?.mockup ? (
          <img src={fileUrl(canvas.mockup)} alt="" className={`${SQUARE} object-cover lg:object-contain`} />
        ) : (
          <span
            className={`grid place-items-center ${SQUARE} ${canvas ? "bg-on-brand/10" : `bg-raised ${stageColor.tufting}`}`}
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
      <span className="hidden text-sm lg:block lg:max-xl:text-xs">
        {!isOnly && <span className="block break-words font-semibold">{frame.name}</span>}
        {canvas ? (
          <span className="flex flex-wrap justify-between gap-x-2">
            <span className="font-semibold">{t("home.monthCount", { n: rugs.length })}</span>
            <span className="text-on-brand/90">{day(canvas.stretched_on)}</span>
          </span>
        ) : (
          <span className={`block text-muted ${isOnly ? "text-center" : ""}`}>{t("home.frameFree")}</span>
        )}
      </span>
    </a>
  );
}
