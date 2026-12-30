import { Calendar } from "lucide-react";
import { t } from "../i18n";
import { monthName, monthsOf, yearOf, yearsOf } from "../lib/period";
import { Select } from "./form";

/** Год, а после него, если нужно, месяц. days: дни всех записей, предлагаем только то, где они есть.
 *  Значение периода описано в lib/period.ts. */
type Props = { days: string[]; value: string; onChange: (period: string) => void };
export const PeriodFilter = ({ days, value, onChange }: Props) => {
  const year = yearOf(value);
  return (
    // На телефоне «Весь период» и «Сентябрь» помещаются целиком: пока месяца нет, год на всю ширину.
    <div className={`grid gap-3 @half:grid-cols-2 ${year ? "grid-cols-2" : ""}`}>
      <Select label={t("period.year")} icon={Calendar} value={year} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("period.all")}</option>
        {yearsOf(days).map((y) => (
          <option key={y}>{y}</option>
        ))}
      </Select>
      {year && (
        <Select label={t("period.month")} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value={year}>{t("period.wholeYear")}</option>
          {monthsOf(days, year).map((m) => (
            <option key={m} value={m}>
              {monthName(m)}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
};
