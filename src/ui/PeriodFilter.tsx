import { Calendar } from "lucide-react";
import { t } from "../i18n";
import { today } from "../lib/format";
import { monthName, monthOf, monthsOf, periodKind, periodName, yearOf, yearsOf } from "../lib/period";
import { Select } from "./form";

/** Весь период, месяц или год, а во втором поле какой месяц. Сначала открывается этот месяц.
 *  days: дни всех записей, остальное предлагаем только там, где они есть. Значение периода описано в lib/period.ts. */
type Props = { days: string[]; value: string; onChange: (period: string) => void };
export const PeriodFilter = ({ days, value, onChange }: Props) => {
  const kind = periodKind(value),
    thisMonth = monthOf(today());
  // Квартал и свои дни приходят только из рапорта: здесь их видно, но выбрать заново нельзя.
  const isOwn = kind === "quarter" || kind === "range",
    hasMonths = kind === "month" || kind === "year";
  const months =
    kind === "month"
      ? monthsOf([...days, thisMonth, value])
          .map((m) => ({ id: m, name: `${monthName(m)} ${yearOf(m)}` }))
          .reverse()
      : monthsOf(days, value).map((m) => ({ id: m, name: monthName(m) }));
  return (
    // На телефоне подписи помещаются целиком: рядом стоят только год и месяц без года.
    <div className={`grid gap-3 @half:grid-cols-2 ${kind === "year" ? "grid-cols-2" : ""}`}>
      <Select
        label={t("period.which")}
        icon={Calendar}
        value={kind === "month" ? thisMonth : value}
        onChange={(e) => onChange(e.target.value)}
      >
        {isOwn && <option value={value}>{periodName(value)}</option>}
        <option value="">{t("period.all")}</option>
        <option value={thisMonth}>{t("period.month")}</option>
        {yearsOf(days).map((y) => (
          <option key={y}>{y}</option>
        ))}
      </Select>
      {hasMonths && (
        <Select label={t("period.pickMonth")} value={value} onChange={(e) => onChange(e.target.value)}>
          {kind === "year" && <option value={value}>{t("period.wholeYear")}</option>}
          {months.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
};
