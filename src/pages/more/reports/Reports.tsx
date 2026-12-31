import { moneyDays } from "../../../../shared/report";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { today } from "../../../lib/format";
import { links, REPORT_VIEWS, reportPeriod, reportView } from "../../../lib/links";
import { yearOf } from "../../../lib/period";
import { replaceRoute } from "../../../lib/route";
import { writeOffDay } from "../../../lib/stock";
import { Chips } from "../../../ui";
import { MaterialReport } from "./MaterialReport";
import { MoneyReport } from "./MoneyReport";
import { PeriodPicker } from "./PeriodPicker";
import { StockReport } from "./StockReport";

/** Рапорты за период. Адрес: #more/reports/2026-12/materials, без периода текущий год, без вида финансы. */
export function Reports({ path: [part, name] }: { path: string[] }) {
  const { s } = useApp();
  const period = reportPeriod(part) ?? yearOf(today()),
    view = reportView(name),
    days = moneyDays(s).sort(),
    [firstDay = today()] = [...days, ...s.writeoffs.map(writeOffDay)].sort();
  // Другой период или вид заменяет адрес: «Назад» уводит из рапорта, а не листает выбранное.
  const open = (...to: Parameters<typeof links.report>) => replaceRoute(links.report(...to));
  const picker = <PeriodPicker period={period} first={firstDay} onChange={(next) => open(next, view)} />;
  return (
    <div className="space-y-4">
      {/* Линия отделяет разделы рапорта от выбора периода. */}
      <div className="border-b border-line pb-4">
        <Chips
          strong
          columns={3}
          label={t("report.view")}
          value={view}
          onChange={(next) => open(period, next)}
          items={REPORT_VIEWS.map((k) => [k, t(`report.view.${k}`)])}
        />
      </div>
      {view === "stock" ? (
        <StockReport period={period} picker={picker} />
      ) : (
        <>
          {picker}
          {view === "money" ? <MoneyReport period={period} days={days} /> : <MaterialReport period={period} />}
        </>
      )}
    </div>
  );
}
