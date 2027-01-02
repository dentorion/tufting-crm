import { Check, ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { openPlans, planState } from "../../../../shared/production";
import type { ProductionPlan } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp, useRun } from "../../../lib/api";
import { day, today } from "../../../lib/format";
import { links, NEW_PLAN } from "../../../lib/links";
import { dueColor, dueDate, dueText } from "../../../lib/production";
import { replaceRoute } from "../../../lib/route";
import { Button, Confirm, ErrorText, IconButton, Muted, Note, Row, SmallButton } from "../../../ui";
import { PlanForm } from "./PlanForm";

/** План производства: к какой дате какой ковёр сделать. Адрес #more/production/<запись> сразу открывает её, new открывает новую. */
export function Plans({ path: [opened] }: { path: string[] }) {
  const { s, act } = useApp(),
    { error, run } = useRun();
  const now = today(),
    plans = openPlans(s.production_plans, now),
    done = s.production_plans.filter((p) => p.done_on).sort((a, b) => (a.done_on! < b.done_on! ? 1 : -1));
  const [editing, setEditing] = useState<typeof NEW_PLAN | ProductionPlan | null>(
      opened === NEW_PLAN ? NEW_PLAN : (plans.find((p) => p.id === opened) ?? null),
    ),
    [removing, setRemoving] = useState<ProductionPlan | null>(null);
  const closeForm = () => {
    setEditing(null);
    // Окно открыл адрес: без этого обновлённая страница открыла бы его снова.
    if (opened) replaceRoute(links.production);
  };
  const removeButton = (p: ProductionPlan) => (
    <IconButton danger icon={Trash2} label={t("make.remove", { name: p.title })} onClick={() => setRemoving(p)} />
  );
  return (
    <>
      <Button primary icon={Plus} className="w-full md:w-auto" onClick={() => setEditing(NEW_PLAN)}>
        {t("make.add")}
      </Button>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3">
        {plans.map((p) => (
          <PlanRow
            key={p.id}
            plan={p}
            now={now}
            onEdit={() => setEditing(p)}
            onDone={() => run("production.done", { plan_id: p.id, date: now })}
          >
            {removeButton(p)}
          </PlanRow>
        ))}
        {!plans.length && <Muted>{t("make.none")}</Muted>}
      </div>
      {done.length > 0 && (
        <details className="group mt-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            {t("make.doneCount", { n: done.length })}
            <ChevronDown aria-hidden className="size-4 transition group-open:rotate-180" />
          </summary>
          {done.map((p) => (
            <Row key={p.id}>
              <div className="min-w-0 flex-1">
                <div className="wrap-break-word">{p.title}</div>
                {p.comment && <div className="text-sm wrap-break-word">{p.comment}</div>}
                <Muted>{t("make.doneOn", { d: day(p.done_on!) })}</Muted>
              </div>
              <span className="flex shrink-0">
                <IconButton
                  icon={RotateCcw}
                  label={t("make.reopen", { name: p.title })}
                  onClick={() => run("production.reopen", { plan_id: p.id })}
                />
                {removeButton(p)}
              </span>
            </Row>
          ))}
        </details>
      )}
      {editing && <PlanForm plan={editing === NEW_PLAN ? null : editing} onClose={closeForm} />}
      {removing && (
        <Confirm
          title={t("make.removeTitle", { name: removing.title })}
          onClose={() => setRemoving(null)}
          onConfirm={() => act("production.remove", { plan_id: removing.id })}
        >
          <Note>{t("make.removeHint")}</Note>
        </Confirm>
      )}
    </>
  );
}

/** Событие, какой ковёр и срок. Кнопки на телефоне под текстом, шире справа. children: кнопка удаления. */
type PlanRowProps = {
  plan: ProductionPlan;
  now: string;
  onEdit: () => void;
  onDone: () => void;
  children: ReactNode;
};
function PlanRow({ plan, now, onEdit, onDone, children }: PlanRowProps) {
  const when = dueText(plan.due, now),
    date = dueDate(plan.due),
    rest = [when !== date && date, plan.yearly && t("make.yearly").toLowerCase()].filter(Boolean);
  return (
    <Row className="flex-wrap justify-between gap-y-1 sm:flex-nowrap">
      <div className="min-w-0 basis-full sm:flex-1">
        <div className="font-medium wrap-break-word">{plan.title}</div>
        {plan.comment ? (
          <div className="text-sm wrap-break-word">{plan.comment}</div>
        ) : (
          <button type="button" onClick={onEdit} className="-my-1 py-1 text-sm text-muted hover:text-ink">
            {t("make.noRug")}
          </button>
        )}
        <div className="text-sm text-muted">
          <span className={`font-semibold ${dueColor[planState(plan, now)]}`}>{when}</span>
          {rest.map((x) => `, ${x}`)}
        </div>
      </div>
      <SmallButton icon={Check} text={t("make.done")} label={t("make.doneOf", { name: plan.title })} onClick={onDone} />
      <span className="flex shrink-0">
        <IconButton icon={Pencil} label={t("make.edit", { name: plan.title })} onClick={onEdit} />
        {children}
      </span>
    </Row>
  );
}
