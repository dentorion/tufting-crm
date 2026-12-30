import { day } from "../../lib/format";
import { yearOf } from "../../lib/period";
import { type ChartScale, MIDDLE } from "./chartScale";

/** Уже этой доли ширины подпись года не помещается. */
const MIN_YEAR_WIDTH = 12;
/** Правее этого места подпись месяца заканчивается на своей точке, чтобы не выйти за край. */
const RIGHT_EDGE = 90;

/** «12.2026» */
const monthLabel = (d: string) => `${d.slice(5, 7)}.${yearOf(d)}`;

/** Подписи под диаграммой: годы, месяцы или крайние даты. */
export const DateAxis = ({ x, years, months, edges }: ChartScale) => (
  <div aria-hidden className="relative mx-2 mt-2 h-4">
    {years
      .filter((s) => s.to - s.from >= MIN_YEAR_WIDTH)
      .map((s) => (
        <Label key={s.year} at={(s.from + s.to) / 2} shift={MIDDLE} text={s.year} />
      ))}
    {months.map((d) => (
      <Label key={d} at={x(d)} shift={x(d) > RIGHT_EDGE ? 100 : MIDDLE} text={monthLabel(d)} />
    ))}
    {/* У левого края подпись начинается от точки, у правого заканчивается на ней. */}
    {edges.map((d) => (
      <Label key={d} at={x(d)} shift={x(d)} text={day(d)} />
    ))}
  </div>
);

/** shift: на какую долю своей ширины подпись сдвинута влево от места at. */
const Label = ({ at, shift, text }: { at: number; shift: number; text: string }) => (
  <span className="absolute whitespace-nowrap" style={{ left: `${at}%`, translate: `-${shift}%` }}>
    {text}
  </span>
);
