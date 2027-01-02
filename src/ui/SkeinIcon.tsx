import { brightness } from "../lib/stock";

/** Ниже этого процента остаток уже не разглядеть. */
const MIN_FILL_PERCENT = 8;
/** Светлее этого витки рисуем тёмными, темнее светлыми. */
const LIGHT_YARN = 90;
const BODY = "M8 6Q20 0 32 6Q38 12 36.5 28Q38 44 32 50Q20 56 8 50Q2 44 3.5 28Q2 12 8 6Z";
const WINDINGS =
  "M4 16Q19 5 33 7M3.6 25Q20 11 36.4 15M3.4 34Q20 19 36.6 23.5M3.6 42.5Q20 27 36.6 32M6.5 48.5Q21 35 36.4 41M15 52.6Q26 43.5 34.5 47.5";

type SkeinIconProps = {
  hex: string;
  /** Сколько осталось от целого мотка, от 0 до 1. */
  part: number;
  /** Сколько таких мотков: плашка под мотком, чтобы не спутать с весом. */
  count?: string;
  /** Вес, обычной подписью под мотком. */
  weight?: string;
  /** Свой размер, от места не зависит. Пропорции мотка 5:7. */
  className?: string;
  /** Без своего размера моток занимает всё отведённое место, но не шире этого. */
  max?: string;
  /** Подписи справа от мотка, а не под ним: строка вдвое ниже. */
  inline?: boolean;
};
/** Моток цвета своей пряжи. Начатый закрашен снизу по остатку, контур виден и у белой, и у чёрной пряжи. */
export function SkeinIcon({ hex, part, count, weight, className, max = "max-w-10", inline }: SkeinIconProps) {
  const empty = part > 0 ? (part < 1 ? 100 - Math.max(MIN_FILL_PERCENT, part * 100) : 0) : 100;
  const picture = (
    <span className={`relative block ${className ?? `aspect-5/7 w-full ${max}`}`}>
      <svg aria-hidden viewBox="0 0 40 56" className="absolute inset-0 size-full">
        <path d={BODY} className="fill-raised" />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 40 56"
        className="absolute inset-0 size-full"
        style={{ clipPath: `inset(${empty}% 0 0 0)` }}
      >
        <path d={BODY} fill={hex} />
        <path
          d={WINDINGS}
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
          stroke={brightness(hex) > LIGHT_YARN ? "#0000004d" : "#ffffff59"}
        />
      </svg>
      <svg aria-hidden viewBox="0 0 40 56" className="absolute inset-0 size-full">
        <path d={BODY} fill="none" strokeWidth="1.5" className="stroke-edge" />
      </svg>
    </span>
  );
  if (!count && !weight) return picture;
  // Подпись не растягивает моток со своим размером: в строке рядом с ним стоит текст.
  const width = className ? "shrink-0" : "w-full";
  return (
    <span className={inline ? "flex items-center gap-1" : `flex ${width} flex-col items-center gap-0.5`}>
      {picture}
      {count && (
        <span className="rounded-full bg-ink px-[0.45em] text-(length:--caption) leading-tight font-bold text-paper">
          {count}
        </span>
      )}
      {weight && <span className="whitespace-nowrap text-(length:--caption) leading-tight text-muted">{weight}</span>}
    </span>
  );
}
