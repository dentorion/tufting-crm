import { ChevronDown, ChevronRight, Image as ImageIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { isOnFrame, stepOf } from "../../../shared/domain";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { day, daysUntil, grams, qty, size } from "../../lib/format";
import { links, rugView } from "../../lib/links";
import { rugsOf, scrappedName, stepName } from "../../lib/stock";
import { Card, Muted, useParts } from "../../ui";

/** Полотна, работа на которых закончилась, новые сверху. Адрес #more/archive/<полотно>/<ковёр> сразу раскрывает нужное и выделяет ковёр. */
export function Archive({ path: [chosen, rugId] }: { path: string[] }) {
  const { s } = useApp();
  const list = s.canvases
    .filter((c) => !isOnFrame(c))
    .sort((a, b) => (b.ended?.at ?? "").localeCompare(a.ended?.at ?? "") || b.number - a.number);
  const { shown, more } = useParts(list, { opened: list.findIndex((c) => c.id === chosen) });
  if (!list.length)
    return (
      <Card>
        <Muted>{t("archive.none")}</Muted>
      </Card>
    );
  return (
    <div className="max-w-4xl space-y-3">
      {shown.map((c) => (
        <CanvasRecord key={c.id} canvas={c} chosen={c.id === chosen} rugId={rugId} />
      ))}
      {more}
    </div>
  );
}

function CanvasRecord({ canvas: c, chosen, rugId }: { canvas: Canvas; chosen: boolean; rugId?: string }) {
  const { s } = useApp();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!chosen) return;
    const rug = ref.current?.querySelector("[aria-current]");
    if (rug) rug.scrollIntoView({ block: "center" });
    else ref.current?.scrollIntoView({ block: "nearest" });
  }, [chosen, rugId]);
  const rugs = rugsOf(s, c),
    frame = s.frames.find((f) => f.id === c.frame_id)!,
    { ended } = c,
    torn = c.stage === "torn",
    days = ended ? daysUntil(c.stretched_on, ended.at) : -1,
    yarn = rugs.reduce((sum, r) => sum + r.yarn_g, 0);
  return (
    <details ref={ref} open={chosen} className="group scroll-mt-4 rounded-3xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-3xl p-4 transition hover:bg-raised/50 sm:p-5 [&::-webkit-details-marker]:hidden">
        {c.mockup ? (
          <img
            src={fileUrl(c.mockup)}
            alt={t("mockup.title")}
            loading="lazy"
            className="size-16 shrink-0 rounded-xl object-cover"
          />
        ) : (
          <span aria-hidden className="grid size-16 shrink-0 place-items-center rounded-xl bg-raised text-muted">
            <ImageIcon className="size-6" />
          </span>
        )}
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block break-words font-semibold leading-snug">{frame.name}</span>
          <span className="block text-sm text-muted">
            {t("home.canvas", { n: c.number })} · {t("home.monthCount", { n: rugs.length })}
          </span>
          <span className="block text-[13px] text-muted">
            {day(c.stretched_on)}
            {ended && ` → ${day(ended.at)}`}
          </span>
          <span className="flex flex-wrap items-center gap-2 text-sm empty:hidden">
            {torn && <Mark danger>{t(ended?.type === "frame.remove" ? "archive.withFrame" : "archive.torn")}</Mark>}
            {!torn && !c.glue_g && <Mark>{t("archive.noGlue")}</Mark>}
          </span>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="space-y-4 border-t border-line p-4 sm:p-5">
        <dl className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
          <Fact name={t("archive.stretched")}>{day(c.stretched_on)}</Fact>
          {ended && (
            <Fact name={torn ? t("archive.writtenOff") : t("archive.waitShear", { step: stepName(s, "wait_shear") })}>
              {day(ended.at)}
            </Fact>
          )}
          {days >= 0 && <Fact name={t("archive.days")}>{days || t("archive.sameDay")}</Fact>}
          {ended && <Fact name={t(torn ? "archive.byTorn" : "archive.by")}>{ended.user}</Fact>}
          <Fact name={t("archive.size")}>{size(c)}</Fact>
          <Fact name={t("archive.canvas")}>{qty("canvas", c.width_cm * c.length_cm)}</Fact>
          {yarn > 0 && <Fact name={t("archive.yarn")}>{grams(yarn)}</Fact>}
          {c.glue_g > 0 && <Fact name={t("archive.glue")}>{grams(c.glue_g)}</Fact>}
        </dl>
        {rugs.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {rugs.map((r) => (
              <li key={r.id}>
                <RugLine rug={r} chosen={r.id === rugId} />
              </li>
            ))}
          </ul>
        ) : (
          <Muted>{t("archive.noRugs")}</Muted>
        )}
      </div>
    </details>
  );
}

const Mark = ({ danger, children }: { danger?: boolean; children: ReactNode }) => (
  <span
    className={`rounded-md px-2 py-0.5 text-xs font-medium ${danger ? "bg-danger/15 text-danger" : "bg-tint text-accent"}`}
  >
    {children}
  </span>
);

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 text-sm">
    <dt className="text-muted">{name}</dt>
    <dd className="min-w-0 break-words text-right font-medium">{children}</dd>
  </div>
);

/** Ковёр с полотна и где он сейчас. Ведёт в свой список на складе, списанный никуда не ведёт. */
function RugLine({ rug, chosen }: { rug: Rug; chosen: boolean }) {
  const { s } = useApp();
  const step = stepOf(rug),
    view = rugView(rug),
    own = s.statuses.find((x) => x.id === rug.status_id)?.name;
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-medium">{rug.name}</span>
        <span className="block text-sm text-muted">
          {[size(rug), rug.yarn_g > 0 && t("archive.rugYarn", { g: grams(rug.yarn_g) })].filter(Boolean).join(" · ")}
        </span>
      </span>
      <span className="text-right text-sm font-medium">
        {step === "scrapped" ? scrappedName(rug) : (own ?? stepName(s, step))}
      </span>
    </>
  );
  const look = `flex min-h-14 items-center gap-3 py-2 ${chosen ? "-mx-3 rounded-xl bg-tint px-3" : ""}`,
    current = chosen || undefined;
  return view ? (
    <a href={links.rugs(view, rug.id)} aria-current={current} className={`${look} transition hover:text-accent`}>
      {content}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted" />
    </a>
  ) : (
    <div aria-current={current} className={`${look} text-muted`}>
      {content}
    </div>
  );
}
