import { Braces, Download, FileSpreadsheet, LayoutGrid, Receipt, Warehouse } from "lucide-react";
import { type ReactNode, useState } from "react";
import { isOnFrame } from "../../../shared/domain";
import type { Scope } from "../../../shared/exchange";
import type { State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { currentRugs, exportNow, type Format, stock } from "../../lib/export";
import { isInPeriod } from "../../lib/period";
import { deviceZone } from "../../lib/zones";
import { Button, Card, Chips, ErrorText, Muted, PeriodFilter } from "../../ui";

/** Что окажется в файле: одной строкой под выбором. */
function contents(s: State, scope: Scope, period: string): string {
  if (scope === "all") return t("export.has.all");
  if (scope === "stock")
    return t("export.has.stock", {
      items: stock(s).length,
      rugs: currentRugs(s).length,
      canvases: s.canvases.filter(isOnFrame).length,
    });
  const found = s.purchases.filter((p) => isInPeriod(p.bought_on, period));
  return t("export.has.purchases", { n: found.length, rows: found.flatMap((p) => p.items).length });
}

/** Выгрузка данных в файл. Собирается прямо в браузере из свежих данных сервера. */
export function Export() {
  const { s, me } = useApp();
  const [scope, setScope] = useState<Scope>("all"),
    [period, setPeriod] = useState(""),
    [format, setFormat] = useState<Format>("xlsx"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await exportNow(format, { scope, period, timeZone: me.timezone ?? deviceZone() });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="space-y-6 md:max-w-2xl">
      <Choice title={t("export.what")}>
        <Chips
          spaced
          label={t("export.what")}
          value={scope}
          onChange={setScope}
          items={[
            ["all", t("export.scope.all"), LayoutGrid],
            ["purchases", t("export.scope.purchases"), Receipt],
            ["stock", t("export.scope.stock"), Warehouse],
          ]}
        />
        {scope === "purchases" && (
          <PeriodFilter days={s.purchases.map((p) => p.bought_on)} value={period} onChange={setPeriod} />
        )}
        <Muted>{contents(s, scope, period)}</Muted>
      </Choice>
      <Choice title={t("export.format")}>
        <Chips
          spaced
          label={t("export.format")}
          value={format}
          onChange={setFormat}
          items={[
            ["xlsx", t("export.format.xlsx"), FileSpreadsheet],
            ["json", t("export.format.json"), Braces],
          ]}
        />
        <Muted>{t(`export.about.${format}`)}</Muted>
      </Choice>
      <div className="space-y-3 border-t border-line pt-6">
        <Button primary icon={Download} disabled={busy} className="w-full sm:w-auto" onClick={save}>
          {t(busy ? "export.busy" : "export.do")}
        </Button>
        <ErrorText>{error}</ErrorText>
        {scope !== "purchases" && <Muted>{t("export.noMockups")}</Muted>}
        <Muted>{t("export.forImport")}</Muted>
      </div>
    </Card>
  );
}

const Choice = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-lg font-semibold leading-tight">{title}</h2>
    {children}
  </section>
);
