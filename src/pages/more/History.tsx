import { Undo2 } from "lucide-react";
import { useState } from "react";
import type { HistoryEvent } from "../../../shared/types";
import { t } from "../../i18n";
import { request, useApp } from "../../lib/api";
import { eventText } from "../../lib/events";
import { dateTime } from "../../lib/format";
import { eventIcon } from "../../lib/icons";
import { lastUndoable } from "../../lib/stock";
import { Button, Card, Confirm, IconTile, Muted, Note, Row, useParts } from "../../ui";

/** Последние действия и отмена самого последнего. */
export function History() {
  const { s, act } = useApp();
  const [asking, setAsking] = useState<HistoryEvent | null>(null);
  const last = lastUndoable(s);
  // С данными приходят только последние события, старые берём с сервера. Появилось новое действие: собираем список заново.
  const newest = s.events[0]?.seq;
  const [older, setOlder] = useState<{ newest?: number; events: HistoryEvent[] }>({ events: [] });
  const events = older.newest === newest ? [...s.events, ...older.events] : s.events;
  const { shown, more } = useParts(events, {
    total: s.events_total,
    load: async () => {
      const next = await request<HistoryEvent[]>(`events?before=${events.at(-1)!.seq}`);
      setOlder({ newest, events: [...events.slice(s.events.length), ...next] });
    },
  });
  return (
    <>
      {last && (
        <Button icon={Undo2} onClick={() => setAsking(last)}>
          {t("more.undo")}
        </Button>
      )}
      <Card>
        {!s.events.length && <Muted>{t("empty")}</Muted>}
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
