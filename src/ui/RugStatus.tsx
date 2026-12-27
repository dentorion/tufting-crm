import { stepOf } from "../../shared/domain";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { useApp, useRun } from "../lib/api";
import { ownStatuses, stepName } from "../lib/stock";
import { ErrorText } from "./basic";
import { Options } from "./form";

/** Выбор своего статуса внутри этапа. Пока своих статусов на этом этапе нет, выбирать не из чего. */
export function RugStatus({ rug }: { rug: Rug }) {
  const { s } = useApp(),
    { error, run } = useRun();
  const step = stepOf(rug);
  if (step === "scrapped") return null;
  const own = ownStatuses(s, step);
  if (!own.length) return null;
  return (
    <>
      <select
        aria-label={`${t("status.own")}: ${rug.name}`}
        value={rug.status_id ?? ""}
        onChange={(e) => run("rug.status", { rug_id: rug.id, status_id: e.target.value || null })}
        className="min-h-11 max-w-full rounded-xl border border-field bg-input px-3 font-medium hover:border-muted"
      >
        <option value="">{stepName(s, step)}</option>
        <Options items={own} />
      </select>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
