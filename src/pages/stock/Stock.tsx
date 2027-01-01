import { useState } from "react";
import { t } from "../../i18n";
import { LEFTOVERS, STOCK_TABS, stockPlace } from "../../lib/links";
import { MaterialList, Materials } from "./Materials";
import { Plan } from "./Plan";
import { Rugs } from "./Rugs";
import { WriteOffs } from "./WriteOffs";

/** На телефоне вкладки идут в два ряда: три и две. */
const FIRST_ROW = 3;

/** Раздел «Склад». link: что открыть, часть адреса после #stock/. rugId: ковёр, который показать. period: за какой период. */
type Props = { link?: string; rugId?: string; period?: string };
export function Stock({ link, rugId, period }: Props) {
  // Выбор внутри вкладок держим здесь, чтобы он не сбрасывался при переходе между ними.
  const place = stockPlace(link);
  const [tab, setTab] = useState(place.tab),
    [view, setView] = useState(place.view),
    [kind, setKind] = useState(place.kind),
    [onlyLeft, setOnlyLeft] = useState(rugId === LEFTOVERS);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-6 rounded-xl bg-surface p-1 @half:grid-cols-5 md:max-w-3xl">
        {STOCK_TABS.map((k, i) => (
          <button
            type="button"
            key={k}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-11 rounded-lg text-sm font-semibold text-muted sm:text-base @half:col-span-1 aria-pressed:bg-paper aria-pressed:text-ink ${i < FIRST_ROW ? "col-span-2" : "col-span-3"}`}
          >
            {t(`stock.${k}`)}
          </button>
        ))}
      </div>
      {tab === "materials" && (
        <Materials kind={kind} onKind={setKind} onlyLeft={onlyLeft} onAll={() => setOnlyLeft(false)} />
      )}
      {tab === "rugs" && <Rugs view={view} onView={setView} rugId={rugId} firstPeriod={period} />}
      {tab === "tools" && <MaterialList kind="tool" />}
      {tab === "plan" && <Plan />}
      {tab === "writeoffs" && <WriteOffs link={rugId} firstPeriod={period} />}
    </div>
  );
}
