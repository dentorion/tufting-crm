import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { useState } from "react";
import { isOptionalStep, RUG_STEPS, type RugStep } from "../../../../shared/domain";
import type { Status } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp, useRun } from "../../../lib/api";
import { stageIcon } from "../../../lib/icons";
import { ownStatuses, stepName } from "../../../lib/stock";
import { ErrorText, IconButton } from "../../../ui";
import { AddRow, EditableRow, Rows } from "./rows";

/** Основные этапы и свои статусы внутри них. */
export function Statuses() {
  const { s } = useApp(),
    { error, run } = useRun();
  const [adding, setAdding] = useState<RugStep | null>(null);
  const move = (status: Status, up: boolean) => run("status.move", { id: status.id, up });
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <Rows>
        {RUG_STEPS.map((step) => {
          const name = stepName(s, step),
            own = ownStatuses(s, step),
            isAdding = adding === step;
          return (
            <li key={step}>
              <EditableRow
                fixed
                kind="status"
                icon={stageIcon[step]}
                item={{ id: step, name }}
                actions={
                  <IconButton
                    icon={Plus}
                    label={t("set.status.addTo", { name })}
                    onClick={() => setAdding(isAdding ? null : step)}
                  />
                }
              >
                {isOptionalStep(step) && (
                  <div className="py-2">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {name}
                      <span className="rounded-md border border-dashed border-accent/50 px-2 py-0.5 text-xs font-medium text-accent">
                        {t("set.status.optional")}
                      </span>
                    </span>
                    <span className="block text-[13px] text-muted">{t("set.status.optionalHint")}</span>
                  </div>
                )}
              </EditableRow>
              {(own.length > 0 || isAdding) && (
                <div className="mb-2 ml-2 border-l border-line pl-[18px] text-sm">
                  {own.map((status, i) => (
                    <EditableRow
                      key={status.id}
                      kind="status"
                      item={status}
                      actions={
                        <>
                          {i > 0 && (
                            <IconButton
                              icon={ArrowUp}
                              label={t("set.up", { name: status.name })}
                              onClick={() => move(status, true)}
                            />
                          )}
                          {i < own.length - 1 && (
                            <IconButton
                              icon={ArrowDown}
                              label={t("set.down", { name: status.name })}
                              onClick={() => move(status, false)}
                            />
                          )}
                        </>
                      }
                    />
                  ))}
                  {isAdding && (
                    <AddRow compact autoFocus kind="status" extra={{ stage: step }} onDone={() => setAdding(null)} />
                  )}
                </div>
              )}
            </li>
          );
        })}
      </Rows>
    </>
  );
}
