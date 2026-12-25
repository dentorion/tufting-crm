import { useState } from "react";
import { t } from "../../i18n";
import { STOCK_TABS, stockPlace } from "../../lib/links";
import { MaterialList, Materials } from "./Materials";
import { Plan } from "./Plan";
import { Rugs } from "./Rugs";
import { WriteOffs } from "./WriteOffs";

/** На телефоне вкладки идут в два ряда: три и две. */
const FIRST_ROW = 3;

/** Раздел «Склад». link: что открыть, часть адреса после #stock/. */
export function Stock({ link }: { link?: string }) {
  // Выбор внутри вкладок держим здесь, чтобы он не сбрасывался при переходе между ними.
  const place = stockPlace(link);
  const [tab, setTab] = useState(place.tab),
    [view, setView] = useState(place.view),
    [kind, setKind] = useState(place.kind);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-6 rounded-xl bg-surface p-1 sm:grid-cols-5 md:max-w-3xl">
        {STOCK_TABS.map((k, i) => (
          <button
            type="button"
            key={k}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-11 rounded-lg text-sm text-muted sm:col-span-1 sm:text-base aria-pressed:bg-paper aria-pressed:font-medium aria-pressed:text-ink ${i < FIRST_ROW ? "col-span-2" : "col-span-3"}`}
          >
            {t(`stock.${k}`)}
          </button>
        ))}
      </div>
      {tab === "materials" && <Materials kind={kind} onKind={setKind} />}
      {tab === "rugs" && <Rugs view={view} onView={setView} />}
      {tab === "tools" && <MaterialList kind="tool" />}
      {tab === "plan" && <Plan />}
      {tab === "writeoffs" && <WriteOffs />}
    </div>
  );
}
