import { Clock, Pencil, Search, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { deviceZone, findZones, timeIn, zoneLabel } from "../../../lib/zones";
import { Button, ErrorText, Field, Muted, Sheet } from "../../../ui";

const ZONES_SHOWN = 30;
const CLOCK_STEP_MS = 1000;

/** Часовой пояс того, кто работает. */
export function Zone() {
  const { me } = useApp();
  const [open, setOpen] = useState(false),
    [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_STEP_MS);
    return () => clearInterval(timer);
  }, []);
  const zone = me.timezone ?? deviceZone();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-raised p-4">
      <div className="text-3xl font-bold tracking-tight">{timeIn(zone, now)}</div>
      <div className="min-w-0 flex-1">
        <div className="break-words font-semibold">{zoneLabel(zone, now)}</div>
        <Muted>{t(me.timezone ? "zone.own" : "zone.device")}</Muted>
      </div>
      <Button icon={Pencil} className="w-full border-muted/40! sm:w-auto" onClick={() => setOpen(true)}>
        {t("zone.change")}
      </Button>
      {open && <ZoneSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

function ZoneSheet({ onClose }: { onClose: () => void }) {
  const { me, setZone } = useApp();
  const [query, setQuery] = useState(""),
    [error, setError] = useState("");
  const found = findZones(query);
  const pick = (zone: string | null) =>
    setZone(zone)
      .then(onClose)
      .catch((e: Error) => setError(e.message));
  return (
    <Sheet icon={Clock} title={t("set.zone.title")} onClose={onClose}>
      <Field
        label={t("zone.search")}
        icon={Search}
        required={false}
        placeholder={t("zone.searchHint")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ErrorText>{error}</ErrorText>
      <Button
        icon={Smartphone}
        aria-pressed={!me.timezone}
        className="w-full aria-pressed:border-accent aria-pressed:text-accent"
        onClick={() => pick(null)}
      >
        {t("zone.device")}
      </Button>
      <ul>
        {found.slice(0, ZONES_SHOWN).map((zone) => (
          <li key={zone}>
            <button
              type="button"
              aria-pressed={zone === me.timezone}
              onClick={() => pick(zone)}
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-2 text-left hover:bg-raised aria-pressed:font-semibold aria-pressed:text-accent"
            >
              <span className="min-w-0 break-words">{zoneLabel(zone)}</span>
              <span className="text-sm text-muted">{timeIn(zone)}</span>
            </button>
          </li>
        ))}
      </ul>
      {!found.length && <Muted>{t("zone.none")}</Muted>}
      {found.length > ZONES_SHOWN && <Muted>{t("zone.more")}</Muted>}
    </Sheet>
  );
}
