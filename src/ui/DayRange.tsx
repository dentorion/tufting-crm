import { t } from "../i18n";
import { today } from "../lib/format";
import { Field } from "./form";

type Props = { from: string; to: string; onChange: (from: string, to: string) => void };
/** Даты «С» и «По». Любую можно оставить пустой. */
export const DayRange = ({ from, to, onChange }: Props) => (
  <div className="grid grid-cols-2 gap-3 md:max-w-lg">
    <Field
      label={t("hist.from")}
      type="date"
      max={to || today()}
      value={from}
      onChange={(e) => onChange(e.target.value, to)}
    />
    <Field
      label={t("hist.to")}
      type="date"
      min={from}
      max={today()}
      value={to}
      onChange={(e) => onChange(from, e.target.value)}
    />
  </div>
);
