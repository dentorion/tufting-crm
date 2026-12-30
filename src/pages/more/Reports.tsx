// «Рыба»: экран будущего подраздела. Кнопки выключены, чисел нет, чтобы никто не принял их за настоящие.
import { Boxes, ChartColumn, TrendingUp } from "lucide-react";
import { t } from "../../i18n";
import { Button, Card, Muted, Title } from "../../ui";

const Soon = () => (
  <span className="rounded-md bg-tint px-2 py-0.5 text-xs font-medium text-accent">{t("more.soon")}</span>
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
