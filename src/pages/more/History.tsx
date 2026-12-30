import { Undo2 } from "lucide-react";
import { useState } from "react";
import { boundsOf, type DaysFilter } from "../../../shared/days";
import type { HistoryEvent } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { eventText } from "../../lib/events";
import { dateTime, today } from "../../lib/format";
import { eventIcon } from "../../lib/icons";
import { useHistory } from "../../lib/history";
import { lastUndoable } from "../../lib/stock";
import { Button, Card, Confirm, ErrorText, IconTile, Muted, Note, Row, useParts } from "../../ui";
import { daysProblem, HistoryFilter, WhoFilter } from "./HistoryFilter";

/** Последние действия и отмена самого последнего. */
export function History() {
  const { s, act, me } = useApp();
  const [asking, setAsking] = useState<HistoryEvent | null>(null),
    [filter, setFilter] = useState<DaysFilter>({ kind: "all" }),
    [who, setWho] = useState("");
  // Отменить можно только самое последнее действие, отбор на это не влияет.
  const last = lastUndoable(s);
  const problem = daysProblem(filter),
    bounds = boundsOf(problem ? { kind: "all" } : filter, today(), me.timezone ?? undefined);
  const { page, error, loadMore } = useHistory(bounds, who);
  const { shown, more } = useParts(page?.events ?? [], {
    resetOn: JSON.stringify([filter, who]),
    total: page?.total,
    load: loadMore,
  });
  return (
    <>
      {last && (
        <Button icon={Undo2} onClick={() => setAsking(last)}>
          {t("more.undo")}
        </Button>
      )}
      <HistoryFilter value={filter} onChange={setFilter} />
      <WhoFilter value={who} onChange={setWho} />
      <ErrorText>{problem || error}</ErrorText>
      {!problem && page && (
        <Card>
          <Muted>
            {page.total
              ? t("hist.found", { n: page.total })
              : t(who ? "hist.noneFound" : filter.kind === "all" ? "empty" : "hist.none")}
          </Muted>
          {shown.map((e) => (
            <Row key={e.seq}>
              <IconTile icon={eventIcon(e.type)} />
              <div className={`min-w-0 flex-1 break-words font-medium ${e.undone ? "text-muted line-through" : ""}`}>
                {eventText(e)}
                <Muted>
                  {e.user} · {dateTime(e.at)}
                  {e.undone ? ` · ${t("more.undone")}` : ""}
                </Muted>
              </div>
            </Row>
          ))}
          {more}
        </Card>
      )}
      {asking && (
        <Confirm
          icon={Undo2}
          title={t("more.undoTitle")}
          submit={t("more.undoDo")}
          cancel={t("more.undoKeep")}
          onClose={() => setAsking(null)}
          onConfirm={() => act("undo", { seq: asking.seq })}
        >
          <div className="font-semibold">
            {eventText(asking)}
            <Muted>
              {asking.user} · {dateTime(asking.at)}
            </Muted>
          </div>
          <Note>{t("more.undoHint")}</Note>
        </Confirm>
      )}
    </>
  );
}
