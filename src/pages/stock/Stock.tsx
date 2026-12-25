import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import { t } from "../../i18n";
import { MaterialList, Materials } from "./Materials";
import { Plan } from "./Plan";
import { Rugs, type RugView } from "./Rugs";
import { WriteOffs } from "./WriteOffs";

const tabs = ["materials", "rugs", "tools", "plan", "writeoffs"] as const;
type Tab = (typeof tabs)[number];
/** На телефоне вкладки идут в два ряда: три и две. */
const FIRST_ROW = 3;

/** Вкладка из адреса: #stock/plan, #stock/writeoffs, #stock/sold (проданные ковры). */
function tabFromHash(): { tab: Tab; view: RugView } {
  const link = location.hash.split("/")[1];
  if (link === "sold") return { tab: "rugs", view: "sold" };
  return { tab: link === "plan" || link === "writeoffs" ? link : "materials", view: "wait_shear" };
}

export function Stock() {
  // Выбор внутри вкладок держим здесь, чтобы он не сбрасывался при переходе между ними.
  const [tab, setTab] = useState(() => tabFromHash().tab),
    [view, setView] = useState(() => tabFromHash().view),
    [kind, setKind] = useState<Kind>("yarn");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-6 rounded-xl bg-surface p-1 sm:grid-cols-5 md:max-w-3xl">
        {tabs.map((k, i) => (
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
