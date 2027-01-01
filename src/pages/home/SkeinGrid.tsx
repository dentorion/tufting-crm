import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import type { Skein, Yarn } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { isWhole } from "../../lib/stock";
import { Muted, SkeinIcon } from "../../ui";

/** Ширина мотка: берём самую большую, при которой помещаются все. */
const WIDTHS = [64, 52, 40, 30];
const HEIGHT_TO_WIDTH = 1.4;
const GAP = 6;
/** Примерно столько же занимает полоса цветов: при переключении блок почти не прыгает. */
const MAX_HEIGHT = 150;
/** Место под «+N» в последнем ряду, в мотках. */
const MORE_CELLS = 2;

/** Сколько мотков и какого размера войдёт в эту ширину. */
function fit(count: number, boxWidth: number) {
  const capacity = (w: number) =>
    Math.max(1, Math.floor((boxWidth + GAP) / (w + GAP))) *
    Math.floor((MAX_HEIGHT + GAP) / (w * HEIGHT_TO_WIDTH + GAP));
  const width = WIDTHS.find((w) => capacity(w) >= count);
  if (width) return { width, shown: count };
  const smallest = WIDTHS[WIDTHS.length - 1];
  return { width: smallest, shown: capacity(smallest) - MORE_CELLS };
}

type Item = { skein: Skein; yarn: Yarn };

/** Все не помещаются: берём по одному мотку каждого цвета, потом по второму и так далее. Порядок сохраняем. */
function pickEveryColor(list: Item[], limit: number): Item[] {
  if (list.length <= limit) return list;
  const seen = new Map<string, number>();
  const ranked = list.map((item, index) => {
    const rank = seen.get(item.yarn.id) ?? 0;
    seen.set(item.yarn.id, rank + 1);
    return { item, index, rank };
  });
  return ranked
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index)
    .map((x) => x.item);
}

type SkeinGridProps = {
  list: Item[];
  /** Где посмотреть остальные мотки. */
  moreHref: string;
};
/** Мотки рядами, каждый своего цвета. Наведение или нажатие показывает под ними, что это за пряжа. */
export function SkeinGrid({ list, moreHref }: SkeinGridProps) {
  const box = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(0),
    [activeId, setActiveId] = useState("");
  // Первый замер до показа: иначе блок вырастает уже на экране, и «Назад» возвращает не на то место.
  useLayoutEffect(() => {
    setBoxWidth(box.current!.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setBoxWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  const { width, shown } = fit(list.length, boxWidth),
    hidden = list.length - shown;
  const visible = pickEveryColor(list, shown),
    active = visible.find((x) => x.skein.id === activeId);
  // Tab заходит в мотки один раз, дальше между ними ходят стрелками.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    buttons[buttons.indexOf(e.target as HTMLButtonElement) + step]?.focus();
  };
  return (
    <>
      <div ref={box} className="flex flex-1 flex-wrap content-center" style={{ gap: GAP }} onKeyDown={onKeyDown}>
        {boxWidth > 0 &&
          visible.map(({ skein, yarn }, i) => (
            <button
              key={skein.id}
              type="button"
              tabIndex={active ? (skein.id === activeId ? 0 : -1) : i ? -1 : 0}
              aria-label={`${yarnName(yarn)}, ${grams(skein.weight_g)}`}
              onClick={() => setActiveId(skein.id)}
              onFocus={() => setActiveId(skein.id)}
              onMouseEnter={() => setActiveId(skein.id)}
              className={`rounded-lg transition ${skein.id === activeId ? "scale-110" : ""}`}
              style={{ width, height: width * HEIGHT_TO_WIDTH }}
            >
              <SkeinIcon hex={yarn.hex} part={skein.weight_g / skein.full_g} className="size-full" />
            </button>
          ))}
        {boxWidth > 0 && hidden > 0 && (
          <a
            href={moreHref}
            aria-label={t("home.moreSkeins", { n: hidden })}
            className="grid place-items-center rounded-lg bg-raised text-sm font-semibold text-accent transition hover:bg-tint"
            style={{ width: width * MORE_CELLS + GAP, height: width * HEIGHT_TO_WIDTH }}
          >
            +{hidden}
          </a>
        )}
      </div>
      <div aria-live="polite" className="mt-3 min-h-10">
        {active ? <Details {...active} /> : <Muted>{t("home.skeinHint")}</Muted>}
      </div>
    </>
  );
}

function Details({ skein, yarn }: { skein: Skein; yarn: Yarn }) {
  const rug = useApp().s.rugs.find((r) => r.id === skein.rug_id);
  const weight = isWhole(skein)
    ? grams(skein.weight_g)
    : t("home.skeinLeft", { left: skein.weight_g, full: skein.full_g });
  return (
    <div className="break-words text-sm font-medium">
      {yarnName(yarn)}
      <Muted>{[weight, rug && t("home.skeinRug", { name: rug.name })].filter(Boolean).join(" · ")}</Muted>
    </div>
  );
}
