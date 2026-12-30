import { brightness } from "../lib/stock";

/** Ниже этого процента остаток уже не разглядеть. */
const MIN_FILL_PERCENT = 8;
/** Светлее этого витки рисуем тёмными, темнее светлыми. */
const LIGHT_YARN = 90;
/** Осталось меньше этой доли: подпись встаёт сверху, где моток пустой. */
const LABEL_ON_TOP = 0.5;
const BODY = "M8 6Q20 0 32 6Q38 12 36.5 28Q38 44 32 50Q20 56 8 50Q2 44 3.5 28Q2 12 8 6Z";
const WINDINGS =
  "M4 16Q19 5 33 7M3.6 25Q20 11 36.4 15M3.4 34Q20 19 36.6 23.5M3.6 42.5Q20 27 36.6 32M6.5 48.5Q21 35 36.4 41M15 52.6Q26 43.5 34.5 47.5";

type SkeinIconProps = {
  hex: string;
  /** Сколько осталось от целого мотка, от 0 до 1. */
  part: number;
  label?: string;
  /** Размер. Пропорции мотка 5:7. */
  className?: string;
};
/** Моток цвета своей пряжи. Начатый закрашен снизу по остатку, контур виден и у белой, и у чёрной пряжи. */
export function SkeinIcon({ hex, part, label, className = "h-14 w-10" }: SkeinIconProps) {
  const empty = part < 1 ? 100 - Math.max(MIN_FILL_PERCENT, part * 100) : 0;
  return (
    <span className={`relative block ${className}`}>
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
      {label && (
        <span
          className={`absolute inset-x-0 ${part < LABEL_ON_TOP ? "top-1.5" : "bottom-1.5"} rounded bg-paper/85 text-center text-xs font-medium text-ink`}
        >
          {label}
        </span>
      )}
    </span>
  );
}
