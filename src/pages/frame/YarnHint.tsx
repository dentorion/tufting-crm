import { BellPlus, ChevronDown, Ruler, Spool } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { MockupColor } from "../../../shared/mockup";
import type { Rug, Yarn } from "../../../shared/types";
import { shortYarnName, yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { links } from "../../lib/links";
import { mockupColors } from "../../lib/mockupColors";
import { guessSpots } from "../../lib/mockupRugs";
import { turned } from "../../lib/shapes";
import { rugsOf } from "../../lib/stock";
import { findOnMockup, mockupFile } from "../../lib/savedMockup";
import { type ColorHint, type YarnMatch, yarnHints, yarnRate } from "../../lib/yarnHint";
import { Button, ErrorText, NotCounted, SmallButton } from "../../ui";
import { AddSheet } from "../stock/Plan";
import { MockupSheet } from "./MockupSheet";
import { TakeYarnSheet } from "./TakeYarnSheet";

/** Какая пряжа похожа на цвета макета. Всегда свёрнута, чтобы не мешать взять другую, и сама ничего не меняет. */
export function YarnHint({ rug }: { rug: Rug }) {
  const [wasOpen, setWasOpen] = useState(false);
  return (
    <details onToggle={() => setWasOpen(true)} className="group/hint">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 hover:text-ink [&::-webkit-details-marker]:hidden">
        {t("hint.title")}
        <ChevronDown aria-hidden className="size-4 shrink-0 transition group-open/hint:rotate-180" />
      </summary>
      {wasOpen && (rug.colors ? <Hints rug={rug} /> : <ByMockup rug={rug} />)}
    </details>
  );
}

/** Цвета у ковра не записаны: считаем их по сохранённому макету. Не вышло: предлагаем показать ковёр вручную. */
function ByMockup({ rug }: { rug: Rug }) {
  const { s } = useApp(),
    canvas = s.canvases.find((c) => c.id === rug.canvas_id)!;
  const [read, setRead] = useState<{ file: Blob; colors: MockupColor[] } | null>(null),
    [error, setError] = useState(""),
    [isOpen, setOpen] = useState(false);
  useEffect(() => {
    let isClosed = false;
    const count = async () => {
      const file = await mockupFile(canvas.mockup!),
        found = await findOnMockup(file),
        work = turned({ width: canvas.work_w_cm, length: canvas.work_l_cm }, found.image),
        spots = guessSpots(rug, found.shapes, { image: found.image, work }, rugsOf(s, canvas));
      if (!isClosed) setRead({ file, colors: spots.length ? mockupColors(found.image, found.owner, spots) : [] });
    };
    count().catch((x: Error) => !isClosed && setError(x.message));
    return () => {
      isClosed = true;
    };
  }, [canvas.mockup]);
  if (error) return <ErrorText>{error}</ErrorText>;
  if (!read)
    return (
      <p role="status" className="pb-2">
        {t("hint.counting")}
      </p>
    );
  if (read.colors.length) return <Hints rug={{ ...rug, colors: JSON.stringify(read.colors) }} />;
  return (
    <div className="space-y-2 pb-2">
      <p>{t("hint.notCounted")}</p>
      <Button icon={Ruler} className="text-ink" onClick={() => setOpen(true)}>
        {t("area.recount")}
      </Button>
      {isOpen && <MockupSheet isSaved canvas={canvas} file={read.file} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Hints({ rug }: { rug: Rug }) {
  const { s } = useApp();
  const [open, setOpen] = useState<{ sheet: "take" | "plan"; yarn: Yarn } | null>(null);
  const rate = yarnRate(s),
    close = () => setOpen(null);
  return (
    <>
      <p className="text-xs">
        {rate ? (rate.rugs ? t("hint.byRugs", { n: rate.rugs }) : t("hint.byNorm")) : t("hint.noRate")}
      </p>
      <ul className="divide-y divide-line pb-2">
        {yarnHints(s, rug).map((color) => (
          <ColorRow key={color.hex} color={color}>
            {(match) => (
              <YarnRow key={match.yarn.id} match={match} onOpen={(sheet) => setOpen({ sheet, yarn: match.yarn })} />
            )}
          </ColorRow>
        ))}
      </ul>
      {open?.sheet === "take" && <TakeYarnSheet rugs={[rug]} yarn={open.yarn} onClose={close} />}
      {open?.sheet === "plan" && <AddSheet yarnId={open.yarn.id} onClose={close} />}
    </>
  );
}

const Dot = ({ hex, className }: { hex: string; className: string }) => (
  <span aria-hidden className={`shrink-0 rounded-full border border-edge ${className}`} style={{ background: hex }} />
);

type ColorRowProps = { color: ColorHint; children: (match: YarnMatch) => ReactNode };
/** Цвет с макета, его доля и вес, под ним пряжа. */
const ColorRow = ({ color: { hex, share, need_g, yarns }, children }: ColorRowProps) => (
  <li className="py-3">
    <div className="flex items-center gap-2.5 text-ink">
      <Dot hex={hex} className="size-7" />
      <span className="flex-1 font-semibold">{t("hint.share", { n: Math.round(share * 100) })}</span>
      <span className="font-semibold">
        {need_g === null ? <NotCounted href={links.norms} /> : `≈ ${grams(need_g)}`}
      </span>
    </div>
    {yarns.length ? (
      <ul className="mt-2 space-y-3">{yarns.map(children)}</ul>
    ) : (
      <p className="mt-2">{t("hint.none")}</p>
    )}
  </li>
);

type YarnRowProps = { match: YarnMatch; onOpen: (sheet: "take" | "plan") => void };
function YarnRow({ match: { yarn, shelf_g, taken_g, missing_g }, onOpen }: YarnRowProps) {
  const { s } = useApp();
  const has = shelf_g + taken_g > 0,
    isShort = !has || !!missing_g,
    isPlanned = s.minimums.some((m) => m.yarn_id === yarn.id);
  const stock = [
    shelf_g > 0 && t("hint.shelf", { g: grams(shelf_g) }),
    taken_g > 0 && t("hint.taken", { g: grams(taken_g) }),
    !has
      ? t("hint.noStock")
      : missing_g !== null && (missing_g ? t("hint.missing", { g: grams(missing_g) }) : t("hint.enough")),
  ];
  return (
    <li className="flex items-start gap-2.5">
      <Dot hex={yarn.hex} className="mx-1 mt-0.5 size-5" />
      <div className="min-w-0 flex-1">
        <div className="break-words text-ink">
          <span title={yarnName(yarn)} className="font-medium">
            {shortYarnName(yarn)}
          </span>
          {yarn.color_name && <span className="text-muted">, {yarn.color_name}</span>}
        </div>
        <div>{stock.filter(Boolean).join(" · ")}</div>
        <div className="flex flex-wrap items-center gap-x-2 text-ink empty:hidden">
          {shelf_g > 0 && (
            <SmallButton
              icon={Spool}
              text={t("hint.take")}
              label={t("hint.takeYarn", { name: yarnName(yarn) })}
              onClick={() => onOpen("take")}
            />
          )}
          {isShort &&
            (isPlanned ? (
              <span className="flex min-h-11 items-center text-muted">{t("hint.planned")}</span>
            ) : (
              <SmallButton
                icon={BellPlus}
                text={t("hint.plan")}
                label={t("hint.planYarn", { name: yarnName(yarn) })}
                onClick={() => onOpen("plan")}
              />
            ))}
        </div>
      </div>
    </li>
  );
}
