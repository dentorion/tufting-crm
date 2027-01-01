import type { ComponentProps } from "react";
import type { Skein, Yarn } from "../../shared/types";
import { modelTitle, shortModel, yarnName, yarnTitle } from "../../shared/yarn";
import { t } from "../i18n";
import { grams, pieces } from "../lib/format";
import { isWhole, totalGrams } from "../lib/stock";
import { type ShelfOrder, shelfGroups, type YarnShelf } from "../lib/yarnShelf";
import { SkeinIcon } from "./SkeinIcon";

/** Размер мотка вне полки. */
const BIG = "h-14 w-10";
const pressable = "rounded-lg aria-pressed:ring-3 aria-pressed:ring-accent";

type SkeinButtonProps = {
  skein: Skein;
  yarn: Yarn;
  pressed?: boolean;
  /** Занять всю ширину места. */
  wide?: boolean;
  onClick: () => void;
};
/** Моток, на который можно нажать: вес подписан снизу. */
export const SkeinButton = ({ skein, yarn, pressed, wide, onClick }: SkeinButtonProps) => (
  <button
    type="button"
    aria-label={`${yarnName(yarn)}, ${grams(skein.weight_g)}`}
    aria-pressed={pressed}
    onClick={onClick}
    className={`${pressable} ${wide ? "w-full" : ""}`}
  >
    <SkeinIcon
      hex={yarn.hex}
      part={skein.weight_g / skein.full_g}
      weight={grams(skein.weight_g)}
      className={wide ? undefined : BIG}
    />
  </button>
);

type CabinetProps = {
  yarns: Yarn[];
  skeins: Skein[];
  order?: ShelfOrder;
  /** Искомый номер цвета. */
  query?: string;
  /** Выбранные мотки. Без picked шкаф только показывает пряжу. */
  picked?: Set<string>;
  onPick?: (ids: Set<string>) => void;
  /** Нажали на полку при просмотре. */
  onOpen?: (y: Yarn) => void;
  /** Мини-режим: одни мотки, цвета разделены линией. Только для просмотра. */
  mini?: boolean;
};

/** Шкаф с пряжей: квадратные полки по одной на цвет. Пустых полок нет. */
export function Cabinet({ yarns, skeins, order = "model", query, mini, ...rest }: CabinetProps) {
  const groups = shelfGroups(yarns, skeins, order, query);
  // Мотки выбирают пальцем, поэтому там полки крупнее.
  const columns = rest.picked
    ? "grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]"
    : "grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]";
  return (
    <div className="space-y-5">
      {groups.map(({ title, shelves }) => {
        const all = shelves.flatMap((x) => x.skeins);
        return (
          <section key={title ?? ""} className="space-y-2">
            {title && (
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h3 className="break-words font-semibold">{title}</h3>
                <span className="text-sm text-muted">
                  {t("stock.colors", { n: shelves.length })} · {pieces(all.length)} · {grams(totalGrams(all))}
                </span>
              </div>
            )}
            {mini ? (
              <MiniShelves shelves={shelves} onOpen={rest.onOpen} />
            ) : (
              <div className={`grid gap-1.5 sm:gap-2 ${columns}`}>
                {shelves.map((x) => (
                  // Один и тот же номер бывает у разных моделей: без заголовка с моделью пишем её на полке.
                  <Shelf key={x.yarn.id} {...x} {...rest} model={title === modelTitle(x.yarn) ? "" : x.yarn.model} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Мест для мотков в строке: первое всегда у целых, остальные у начатых. */
const PLACES = 4;
/** Мест в строке списка: целые и один начатый. */
const INLINE_PLACES = 2;
const shelfBox = "@container flex aspect-square flex-col justify-between rounded-xl bg-raised p-1.5 text-left sm:p-2";
/** Моток на полке при просмотре: в узкой полке ниже, чтобы она осталась квадратной. */
const SMALL = "aspect-5/7 w-full max-w-5 @min-[7rem]:max-w-6";
const placesBox = "w-full items-start";

/** Цвета подряд. Линия стоит слева от каждого, а у первого в строке попадает за край и не видна. */
const MiniShelves = ({ shelves, onOpen }: { shelves: YarnShelf[]; onOpen?: (y: Yarn) => void }) => (
  <div className="flex flex-wrap gap-y-2 overflow-x-clip">
    {shelves.map(({ yarn, skeins }) => {
      const label = `${yarnTitle(yarn)}, ${grams(totalGrams(skeins))}`;
      return (
        <button
          key={yarn.id}
          type="button"
          title={label}
          aria-label={label}
          onClick={() => onOpen?.(yarn)}
          className="relative min-w-11 rounded-lg px-1.5 py-1 transition before:absolute before:inset-y-1 before:-left-px before:w-px before:bg-edge hover:bg-tint focus-visible:-outline-offset-2"
        >
          <SkeinRow
            all
            yarn={yarn}
            skeins={skeins}
            className="flex flex-wrap justify-center gap-1 *:w-7 [--caption:0.6875rem]"
          />
        </button>
      );
    })}
  </div>
);

/** Мотки одной пряжи: целые и начатые от тяжёлых к лёгким. */
function sorted(skeins: Skein[]) {
  const whole = skeins.filter(isWhole),
    weights = [...new Set(whole.map((s) => s.full_g))];
  return {
    open: skeins.filter((s) => !isWhole(s)).sort((a, b) => b.weight_g - a.weight_g),
    groups: weights.map((full_g) => ({
      full_g,
      skeins: whole.filter((s) => s.full_g === full_g),
      // Подпись нужна, только если у этой пряжи есть мотки разного веса.
      weight: weights.length > 1 ? grams(full_g) : undefined,
    })),
  };
}

type Look = Pick<ComponentProps<typeof SkeinIcon>, "className" | "inline">;
/** Моток в строке списка. */
const TINY = "aspect-5/7 w-3";

/** Целых нет: их место занимает бледный контур, чтобы начатые не сдвигались. */
const NoWhole = ({ hex, ...look }: { hex: string } & Look) => (
  <span className="opacity-40">
    <SkeinIcon hex={hex} part={0} count="×0" {...look} />
  </span>
);

type SkeinRowProps = {
  yarn: Yarn;
  skeins: Skein[];
  /** Колонки строки: сколько их и какой ширины. */
  className: string;
  /** Мелкие мотки с подписями справа: для строки списка. */
  inline?: boolean;
  /** Показать каждый начатый моток, а место отсутствующих целых не держать. */
  all?: boolean;
};
/** Остаток пряжи строкой: целые с «×N», за ними начатые с весом. Не поместились: «+N». */
export function SkeinRow({ yarn, skeins, className, inline, all }: SkeinRowProps) {
  const { open, groups } = sorted(skeins);
  const left = (inline ? INLINE_PLACES : PLACES) - Math.max(1, groups.length),
    shown = !all && open.length > left ? open.slice(0, Math.max(inline ? 1 : 0, left - 1)) : open,
    hidden = open.length - shown.length;
  const look: Look = { inline, className: inline ? TINY : SMALL };
  return (
    <span className={`${placesBox} ${className}`}>
      {!all && !groups.length && <NoWhole hex={yarn.hex} {...look} />}
      {groups.map((g) => (
        <SkeinIcon key={g.full_g} hex={yarn.hex} part={1} count={`×${g.skeins.length}`} weight={g.weight} {...look} />
      ))}
      {shown.map((s) => (
        <SkeinIcon key={s.id} hex={yarn.hex} part={s.weight_g / s.full_g} weight={grams(s.weight_g)} {...look} />
      ))}
      {hidden > 0 && (
        <span className={`self-center text-center font-semibold ${inline ? "text-(length:--caption)" : "text-sm"}`}>
          +{hidden}
        </span>
      )}
    </span>
  );
}

type ShelfProps = Pick<CabinetProps, "picked" | "onPick" | "onOpen"> & YarnShelf & { model: string };
/** Полка одного цвета: номер, название цвета, общий вес и строка мотков. При просмотре нажимается целиком, при выборе каждый моток отдельно. */
function Shelf({ yarn, skeins, model, picked, onPick, onOpen }: ShelfProps) {
  const { open, groups } = sorted(skeins),
    total = grams(totalGrams(skeins));
  const about = (
    <span className="block w-full min-w-0 leading-tight">
      <span className="block break-words font-bold">{yarn.color}</span>
      {yarn.color_name && (
        // В узкой полке вторая строка названия не оставила бы места моткам.
        <span
          title={yarn.color_name}
          className="line-clamp-1 text-[0.6875rem] leading-[1.15] break-all @min-[7rem]:line-clamp-2 @min-[7rem]:break-normal @min-[7rem]:wrap-break-word"
        >
          {yarn.color_name}
        </span>
      )}
      <span className="block truncate text-[0.6875rem] text-muted @min-[7rem]:text-xs">
        {[total, shortModel(model)].filter(Boolean).join(" · ")}
      </span>
    </span>
  );
  if (!picked) {
    const isFull = Math.max(1, groups.length) + open.length >= PLACES;
    return (
      <button
        type="button"
        title={yarnTitle(yarn)}
        aria-label={`${yarnTitle(yarn)}, ${total}`}
        onClick={() => onOpen?.(yarn)}
        className={`${shelfBox} transition hover:bg-tint`}
      >
        {about}
        <SkeinRow
          yarn={yarn}
          skeins={skeins}
          className={`grid sm:grid-cols-4 ${isFull ? "grid-cols-4 [--caption:0.625rem] sm:[--caption:0.75rem]" : "grid-cols-3"}`}
        />
      </button>
    );
  }
  const toggle = (id: string) => {
    const ids = new Set(picked);
    if (!ids.delete(id)) ids.add(id);
    onPick?.(ids);
  };
  return (
    <div className={shelfBox}>
      <div className="flex items-start gap-1">
        {about}
        {groups.map((g) => (
          <PutBack key={g.full_g} {...g} yarn={yarn} picked={picked} onToggle={toggle} />
        ))}
      </div>
      <div className={`grid ${placesBox} grid-cols-4`}>
        {!groups.length && <NoWhole hex={yarn.hex} />}
        {groups.map((g) => (
          <WholeSkeins key={g.full_g} {...g} yarn={yarn} picked={picked} onToggle={toggle} />
        ))}
        {open.map((s) => (
          <SkeinButton wide key={s.id} skein={s} yarn={yarn} pressed={picked.has(s.id)} onClick={() => toggle(s.id)} />
        ))}
      </div>
    </div>
  );
}

type WholeSkeinsProps = {
  yarn: Yarn;
  skeins: Skein[];
  weight?: string;
  picked: Set<string>;
  onToggle: (id: string) => void;
};
const wholeName = (yarn: Yarn, weight?: string) => [yarnName(yarn), weight].filter(Boolean).join(", ");

/** Целые мотки одного веса одной иконкой. Нажатие берёт ещё один. */
function WholeSkeins({ yarn, skeins, weight, picked, onToggle }: WholeSkeinsProps) {
  const taken = skeins.filter((s) => picked.has(s.id)).length,
    next = skeins.find((s) => !picked.has(s.id));
  return (
    <button
      type="button"
      aria-label={`${wholeName(yarn, weight)}, +1`}
      aria-pressed={taken > 0}
      onClick={() => next && onToggle(next.id)}
      className={`w-full ${pressable}`}
    >
      <SkeinIcon
        hex={yarn.hex}
        part={1}
        count={taken ? `${taken}/${skeins.length}` : `×${skeins.length}`}
        weight={weight}
      />
    </button>
  );
}

/** «−» в углу полки: положить обратно один целый моток. Виден, только если целые уже взяты. */
function PutBack({ yarn, skeins, weight, picked, onToggle }: WholeSkeinsProps) {
  const last = skeins.findLast((s) => picked.has(s.id));
  if (!last) return null;
  return (
    <button
      type="button"
      aria-label={`${wholeName(yarn, weight)}, −1`}
      onClick={() => onToggle(last.id)}
      className="size-10 shrink-0 rounded-lg border border-edge bg-surface text-xl"
    >
      −
    </button>
  );
}
