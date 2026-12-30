import { Users } from "lucide-react";
import type { ReactElement } from "react";
import { addDays, type DaysFilter, LAST_DAYS } from "../../../shared/days";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today } from "../../lib/format";
import { peopleOf } from "../../lib/people";
import { Chips, Field, UserIcon } from "../../ui";

const lastId = (days: number) => `last${days}`;
const RANGE_DAYS = 7;

/** Что не так с выбранными днями. Пусто: всё в порядке. */
export function daysProblem(filter: DaysFilter): string {
  const [from, to] = filter.kind === "range" ? [filter.from, filter.to] : filter.kind === "day" ? [filter.day, ""] : [];
  if (from && to && from > to) return t("hist.reversed");
  return [from, to].some((x) => x && x > today()) ? t("hist.future") : "";
}

/** Чьи действия показать. Пусто: всех. */
export function WhoFilter({ value, onChange }: { value: string; onChange: (user: string) => void }) {
  const { s } = useApp();
  return (
    <Chips
      columns={3}
      label={t("hist.who")}
      value={value}
      onChange={onChange}
      items={[
        ["", t("hist.everyone"), Users],
        ...peopleOf(s).map(({ id, name, icon }): [string, string, ReactElement] => [
          id,
          name,
          <UserIcon icon={icon} className="size-6" />,
        ]),
      ]}
    />
  );
}

type HistoryFilterProps = { value: DaysFilter; onChange: (filter: DaysFilter) => void };
/** За какие дни показать историю. Поля даты появляются только там, где нужны. */
export function HistoryFilter({ value, onChange }: HistoryFilterProps) {
  const options: Record<string, { name: string; filter: () => DaysFilter }> = {
    all: { name: t("hist.all"), filter: () => ({ kind: "all" }) },
    ...Object.fromEntries(
      LAST_DAYS.map((days) => [
        lastId(days),
        { name: t(days === 1 ? "hist.day1" : "hist.days", { n: days }), filter: () => ({ kind: "last", days }) },
      ]),
    ),
    day: { name: t("hist.date"), filter: () => ({ kind: "day", day: today() }) },
    range: {
      name: t("hist.range"),
      filter: () => ({ kind: "range", from: addDays(today(), 1 - RANGE_DAYS), to: today() }),
    },
  };
  return (
    <div className="space-y-3">
      <Chips
        columns={4}
        label={t("hist.which")}
        value={value.kind === "last" ? lastId(value.days) : value.kind}
        items={Object.entries(options).map(([id, { name }]) => [id, name])}
        onChange={(id) => onChange(options[id].filter())}
      />
      {value.kind === "day" && (
        <div className="md:max-w-xs">
          <Field
            label={t("hist.date")}
            name="date"
            type="date"
            max={today()}
            value={value.day}
            // Стёрли дату: возвращаем сегодня, иначе «Дата» показала бы всю историю.
            onChange={(e) => onChange({ kind: "day", day: e.target.value || today() })}
          />
        </div>
      )}
      {value.kind === "range" && (
        <div className="grid grid-cols-2 gap-3 md:max-w-lg">
          <Field
            label={t("hist.from")}
            type="date"
            max={value.to || today()}
            value={value.from}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
          />
          <Field
            label={t("hist.to")}
            type="date"
            min={value.from}
            max={today()}
            value={value.to}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
