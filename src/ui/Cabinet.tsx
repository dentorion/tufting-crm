import type { Skein, Yarn } from "../../shared/types";
import { yarnName } from "../../shared/yarn";
import { t } from "../i18n";
import { grams } from "../lib/format";
import { isWhole, lightFirst, totalGrams } from "../lib/stock";
import { SkeinIcon } from "./SkeinIcon";

const pressable = "rounded-lg aria-pressed:ring-3 aria-pressed:ring-accent";

type SkeinButtonProps = { skein: Skein; yarn: Yarn; pressed?: boolean; onClick: () => void };
/** Моток, на который можно нажать: с весом на этикетке. */
export const SkeinButton = ({ skein, yarn, pressed, onClick }: SkeinButtonProps) => (
  <button
    type="button"
    aria-label={`${yarnName(yarn)}, ${grams(skein.weight_g)}`}
    aria-pressed={pressed}
    onClick={onClick}
    className={pressable}
  >
    <SkeinIcon hex={yarn.hex} part={skein.weight_g / skein.full_g} label={`${skein.weight_g}`} />
  </button>
);

type CabinetProps = {
  yarns: Yarn[];
  skeins: Skein[];
  /** Выбранные мотки. Без picked шкаф только показывает пряжу. */
  picked?: Set<string>;
  onPick?: (ids: Set<string>) => void;
  /** Нажали на начатый моток при просмотре. */
  onOpen?: (s: Skein) => void;
};
/** Шкаф с пряжей: от светлых цветов к тёмным. */
export function Cabinet({ yarns, skeins, ...rest }: CabinetProps) {
  return (
    <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3 lg:grid-cols-4">
      {lightFirst(yarns).map((y) => (
        <Shelf key={y.id} yarn={y} skeins={skeins.filter((s) => s.yarn_id === y.id && s.state === "shelf")} {...rest} />
      ))}
    </div>
  );
}

function Shelf({ yarn: y, skeins, picked, onPick, onOpen }: Omit<CabinetProps, "yarns"> & { yarn: Yarn }) {
  const open = skeins.filter((s) => !isWhole(s)),
    whole = skeins.filter(isWhole);
  const weights = [...new Set(whole.map((s) => s.full_g))];
  const toggle = (id: string) => {
    const ids = new Set(picked);
    if (!ids.delete(id)) ids.add(id);
    onPick?.(ids);
  };
  return (
    <div className="flex flex-col justify-end pt-4">
      <div className="flex min-h-14 flex-wrap items-end gap-1.5 px-1">
        {open.map((s) => (
          <SkeinButton
            key={s.id}
            skein={s}
            yarn={y}
            pressed={picked?.has(s.id)}
            onClick={() => (picked ? toggle(s.id) : onOpen?.(s))}
          />
        ))}
        {weights.map((full_g) => (
          <WholeSkeins
            key={full_g}
            yarn={y}
            skeins={whole.filter((s) => s.full_g === full_g)}
            weight={weights.length > 1 ? grams(full_g) : undefined}
            picked={picked}
            onToggle={toggle}
          />
        ))}
        {!skeins.length && <span className="pb-1 text-sm text-accent">{t("yarn.none")}</span>}
      </div>
      <div className="mt-1.5 h-2 rounded-sm bg-shelf" />
      <div className="px-1 pt-1 text-sm leading-tight">
        <div className="break-words font-semibold">{yarnName(y)}</div>
        <div className="text-xs text-muted">{grams(totalGrams(skeins))}</div>
      </div>
    </div>
  );
}

type WholeSkeinsProps = {
  yarn: Yarn;
  skeins: Skein[];
  /** Подпись, если у этой пряжи есть мотки разного веса. */
  weight?: string;
  picked?: Set<string>;
  onToggle: (id: string) => void;
};
/** Целые мотки одного веса одной иконкой. При выборе нажатие берёт ещё один. */
function WholeSkeins({ yarn: y, skeins, weight, picked, onToggle }: WholeSkeinsProps) {
  const taken = skeins.filter((s) => picked?.has(s.id)),
    next = skeins.find((s) => !picked?.has(s.id)),
    name = [yarnName(y), weight].filter(Boolean).join(", ");
  return (
    <div className="flex flex-col items-start gap-0.5">
      {weight && <span className="text-xs text-muted">{weight}</span>}
      <div className="flex items-end gap-1.5">
        {picked ? (
          <button
            type="button"
            aria-label={`${name}, +1`}
            aria-pressed={taken.length > 0}
            onClick={() => next && onToggle(next.id)}
            className={pressable}
          >
            <SkeinIcon hex={y.hex} part={1} label={`${taken.length}/${skeins.length}`} />
          </button>
        ) : (
          <SkeinIcon hex={y.hex} part={1} label={`×${skeins.length}`} />
        )}
        {taken.length > 0 && (
          <button
            type="button"
            aria-label={`${name}, −1`}
            onClick={() => onToggle(taken[taken.length - 1].id)}
            className="size-10 rounded-lg border border-line text-xl"
          >
            −
          </button>
        )}
      </div>
    </div>
  );
}
