// «Рыба»: экраны будущих подразделов. Кнопки выключены, чисел нет, чтобы никто не принял их за настоящие.
import {
  Boxes,
  ChartColumn,
  Database,
  Download,
  FileSpreadsheet,
  FileUp,
  ListChecks,
  type LucideIcon,
  Package,
  TrendingUp,
} from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../../i18n";
import { Button, Card, IconTile, Muted, Title } from "../../ui";

const Soon = () => (
  <span className="rounded-md bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">{t("more.soon")}</span>
);

/** Строка с иконкой, названием и пояснением. */
const Line = ({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) => (
  <div className="flex items-start gap-3">
    <IconTile icon={icon} />
    <div className="min-w-0 flex-1 font-semibold">
      {title}
      <Muted>{children}</Muted>
    </div>
  </div>
);

export function Reports() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {(
        [
          ["materials", Boxes],
          ["production", ChartColumn],
          ["sales", TrendingUp],
        ] as const
      ).map(([k, icon]) => (
        <Card key={k} className="flex flex-col gap-4">
          <Title icon={icon} right={<Soon />}>
            {t(`reports.${k}`)}
          </Title>
          <div className="flex-1">
            <Muted>{t(`reports.${k}Hint`)}</Muted>
          </div>
          <Button disabled>{t("reports.open")}</Button>
        </Card>
      ))}
    </div>
  );
}

export function Import() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="space-y-4">
        <Title icon={FileUp} right={<Soon />}>
          {t("import.file")}
        </Title>
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-line px-4 py-8 text-center">
          <Muted>{t("import.drop")}</Muted>
          <Button disabled icon={FileUp}>
            {t("import.choose")}
          </Button>
        </div>
      </Card>
      <Card className="space-y-4">
        <Title icon={ListChecks}>{t("import.steps")}</Title>
        <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-accent">
          <li>{t("import.step1")}</li>
          <li>{t("import.step2")}</li>
          <li>{t("import.step3")}</li>
        </ol>
      </Card>
    </div>
  );
}

export function Export() {
  return (
    <Card className="space-y-5 md:max-w-2xl">
      <Title icon={Download} right={<Soon />}>
        {t("export.format")}
      </Title>
      <Line icon={Database} title={t("export.full")}>
        {t("export.fullHint")}
      </Line>
      <Line icon={FileSpreadsheet} title={t("export.table")}>
        {t("export.tableHint")}
      </Line>
      <div className="border-t border-line pt-5">
        <Line icon={Package} title={t("export.inside")}>
          {t("export.insideList")}
        </Line>
      </div>
      <Button disabled icon={Download} className="w-full sm:w-auto">
        {t("export.do")}
      </Button>
    </Card>
  );
}
