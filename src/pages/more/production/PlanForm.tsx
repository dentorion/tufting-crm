import { Calendar, CalendarCheck, CalendarClock, CalendarDays, Hash, Repeat, Tag } from "lucide-react";
import { useState } from "react";
import { MAX_LENGTH } from "../../../../shared/domain";
import { DEFAULT_LEAD_DAYS, isMonth } from "../../../../shared/production";
import type { ProductionPlan } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { exact, today, WHOLE } from "../../../lib/format";
import { MONTHS } from "../../../lib/production";
import { Choice, CommentField, Field, Options, Select, Sheet } from "../../../ui";

/** На сколько лет вперёд можно выбрать месяц. */
const YEARS_AHEAD = 5;

/** Новый план или правка. Поле месяца есть не во всех браузерах, поэтому месяц и год это два списка. */
export function PlanForm({ plan, onClose }: { plan: ProductionPlan | null; onClose: () => void }) {
  const { act } = useApp();
  const [byMonth, setByMonth] = useState(plan ? isMonth(plan.due) : false),
    [isYearly, setIsYearly] = useState(!!plan?.yearly);
  const [year, month] = (plan?.due ?? today()).split("-"),
    first = Math.min(Number(year), Number(today().slice(0, year.length))),
    last = Math.max(Number(year), Number(today().slice(0, year.length)) + YEARS_AHEAD),
    years = Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
  return (
    <Sheet
      title={t(plan ? "make.editTitle" : "make.add")}
      icon={CalendarClock}
      onClose={onClose}
      onSubmit={(f) => {
        const body = {
          title: f.title,
          due: byMonth ? `${f.year}-${f.month}` : f.date,
          comment: f.comment,
          lead_days: exact(f.lead),
          yearly: isYearly,
        };
        return plan ? act("production.edit", { ...body, plan_id: plan.id }) : act("production.add", body);
      }}
    >
      <Field
        label={t("make.event")}
        name="title"
        icon={Tag}
        maxLength={MAX_LENGTH.name}
        placeholder={t("make.eventExample")}
        defaultValue={plan?.title}
      />
      <Choice
        label={t("make.precision")}
        value={byMonth}
        onChange={setByMonth}
        items={[
          [false, t("make.exactDate"), Calendar],
          [true, t("make.onlyMonth"), CalendarDays],
        ]}
      />
      {byMonth ? (
        <div className="grid grid-cols-2 gap-3">
          <Select label={t("make.month")} name="month" defaultValue={month}>
            <Options items={MONTHS} />
          </Select>
          <Select label={t("make.year")} name="year" defaultValue={year}>
            <Options items={years.map((y) => ({ id: y, name: y }))} />
          </Select>
        </div>
      ) : (
        <Field
          label={t("col.date")}
          name="date"
          type="date"
          defaultValue={plan && !isMonth(plan.due) ? plan.due : ""}
        />
      )}
      <Choice
        label={t("make.repeat")}
        value={isYearly}
        onChange={setIsYearly}
        items={[
          [false, t("make.once"), CalendarCheck],
          [true, t("make.yearly"), Repeat],
        ]}
      />
      <CommentField label={t("make.rug")} defaultValue={plan?.comment} />
      <Field
        label={t("make.lead")}
        name="lead"
        icon={Hash}
        scale={WHOLE}
        defaultValue={plan?.lead_days ?? DEFAULT_LEAD_DAYS}
      />
    </Sheet>
  );
}
