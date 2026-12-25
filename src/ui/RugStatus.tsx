import { stepOf } from "../../shared/domain";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { useApp, useRun } from "../lib/api";
import { ownStatuses, stepName } from "../lib/stock";
import { ErrorText } from "./basic";

/** Метка со своим статусом ковра. На основном статусе её нет: этап и так виден. */
export function StatusBadge({ rug }: { rug: Rug }) {
  const status = useApp().s.statuses.find((x) => x.id === rug.status_id);
  if (!status) return null;
  return <span className="rounded-md bg-good/15 px-2 py-0.5 text-xs font-medium text-good">{status.name}</span>;
}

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
        className="min-h-11 max-w-full rounded-xl border border-line bg-raised px-3 font-medium hover:border-muted"
      >
        <option value="">{stepName(s, step)}</option>
        {own.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
