import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useState } from "react";
import { PLAN_SCRAP_G } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { yarnTitle } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { links } from "../../lib/links";
import { totalGrams } from "../../lib/stock";
import { bandIndex, bandShares, leftovers, shelfGroups, type YarnShelf } from "../../lib/yarnShelf";
import { Button, IconButton, Muted } from "../../ui";
import { YarnSheet } from "../stock/YarnSheet";

/** Пряжа на складе: полоса всех цветов и сколько цветов на исходе. */
export function YarnBand() {
  const { s } = useApp();
  const [opened, setOpened] = useState<Yarn>();
  const shelves = shelfGroups(s.yarns, s.skeins, "color").flatMap((g) => g.shelves),
    few = leftovers(s.yarns, s.skeins).length;
  return (
    <>
      {shelves.length ? <Band shelves={shelves} onOpen={setOpened} /> : <Muted>{t("home.noStock")}</Muted>}
      {few > 0 && (
        <a
          href={links.leftovers}
          className="group mt-3 flex min-h-11 items-center gap-3 border-t border-line pt-3 text-sm font-medium hover:text-accent"
        >
          <span className="flex-1">{t("home.leftovers", { g: PLAN_SCRAP_G, n: few })}</span>
          <ArrowRight aria-hidden className="size-4 shrink-0 text-muted transition group-hover:translate-x-1" />
        </a>
      )}
      {opened && <YarnSheet yarn={opened} onClose={() => setOpened(undefined)} />}
    </>
  );
}

type BandProps = { shelves: YarnShelf[]; onOpen: (yarn: Yarn) => void };
/** Цвет на полосе бывает уже пальца. Поэтому по ней ведут, как по ползунку: увеличенный цвет и подпись показывают,
 *  что выбрано, а открывает кнопка. Мышью попасть легко, там цвет открывается сразу. */
function Band({ shelves, onOpen }: BandProps) {
  const [activeId, setActiveId] = useState("");
  const shares = bandShares(shelves.map((x) => totalGrams(x.skeins))),
    index = shelves.findIndex((x) => x.yarn.id === activeId),
    active = shelves[index];
  const last = shelves.length - 1,
    label = active ? `${yarnTitle(active.yarn)}, ${grams(totalGrams(active.skeins))}` : t("home.bandHint");
  const pick = (i: number) => setActiveId(shelves[Math.min(last, Math.max(0, i))].yarn.id);
  const under = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return bandIndex(shares, (e.clientX - box.left) / box.width);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, Home: -last, End: last }[e.key];
    if (step) pick(index + step);
    else if ((e.key === "Enter" || e.key === " ") && active) onOpen(active.yarn);
    else return;
    e.preventDefault();
  };
  const before = shares.slice(0, Math.max(0, index)).reduce((a, b) => a + b, 0),
    percent = (part: number) => `${part * 100}%`;
  return (
    <>
      <div
        role="slider"
        tabIndex={0}
        aria-label={t("home.band")}
        aria-valuemin={1}
        aria-valuemax={shelves.length}
        aria-valuenow={index + 1}
        aria-valuetext={label}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(under(e));
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || e.buttons) pick(under(e));
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "mouse" && e.button === 0) onOpen(shelves[under(e)].yarn);
        }}
        className="relative h-12 shrink-0 cursor-pointer touch-pan-y select-none rounded-xl"
      >
        <div className="flex size-full overflow-hidden rounded-xl border border-edge">
          {shelves.map(({ yarn }, i) => (
            <span key={yarn.id} style={{ width: percent(shares[i]), background: yarn.hex }} />
          ))}
        </div>
        {active && (
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-y-1 min-w-4 -translate-x-1/2 rounded-md border-2 border-ink shadow-md"
            style={{
              left: percent(before + shares[index] / 2),
              width: percent(shares[index]),
              background: active.yarn.hex,
            }}
          />
        )}
      </div>
      <div className="mt-3 flex min-h-11 items-center gap-1">
        <div aria-live="polite" className="min-w-0 flex-1 break-words text-sm font-medium">
          {active ? label : <Muted>{label}</Muted>}
        </div>
        <IconButton icon={ChevronLeft} label={t("home.bandPrev")} onClick={() => pick(index - 1)} />
        <IconButton icon={ChevronRight} label={t("home.bandNext")} onClick={() => pick(index + 1)} />
        <Button disabled={!active} className="px-3" onClick={() => active && onOpen(active.yarn)}>
          {t("home.bandOpen")}
        </Button>
      </div>
    </>
  );
}
