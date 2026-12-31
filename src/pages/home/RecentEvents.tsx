import { History } from "lucide-react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { eventText } from "../../lib/events";
import { dateTime } from "../../lib/format";
import { blockColor, eventIcon } from "../../lib/icons";
import { links } from "../../lib/links";
import { IconTile, Muted, Row, Title } from "../../ui";
import { LinkArrow, LinkCard } from "./LinkCard";

/** Рядом с «Продажами» событий видно столько, сколько поместится по высоте. */
const RECENT_EVENTS_WIDE = 14;

/** Последние действия. Целиком они в «Ещё → История». */
export function RecentEvents({ className }: { className: string }) {
  const { s } = useApp();
  const recent = s.events.filter((e) => !e.undone && e.type !== "undo").slice(0, RECENT_EVENTS_WIDE);
  return (
    <LinkCard href={links.history} className={className}>
      <Title icon={History} color={blockColor.events} right={<LinkArrow />}>
        {t("home.recent")}
      </Title>
      {!recent.length && (
        <div className="pt-4">
          <Muted>{t("empty")}</Muted>
        </div>
      )}
      {/* В двух колонках высоту задают «Продажи». Строка, которой не хватило места, целиком уходит в соседнюю
          колонку за край и не видна. В одной колонке строк пять. */}
      <div className={recent.length ? "@half:relative @half:min-h-44 @half:flex-1" : ""}>
        <div className="*:w-full @max-half:[&>:nth-child(5)]:border-0 @max-half:[&>:nth-child(n+6)]:hidden @half:absolute @half:inset-0 @half:flex @half:flex-col @half:flex-wrap @half:content-start @half:overflow-hidden">
          {recent.map((e) => (
            <Row key={e.seq}>
              <IconTile icon={eventIcon(e.type)} />
              <div className="min-w-0 flex-1 font-medium">
                {eventText(e)}
                <div className="text-xs font-normal text-muted">
                  {e.user} · {dateTime(e.at)}
                </div>
              </div>
            </Row>
          ))}
        </div>
      </div>
    </LinkCard>
  );
}
