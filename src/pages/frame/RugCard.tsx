import { PackageCheck, Plus, Scale, Spool, Undo2 } from "lucide-react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { size } from "../../lib/format";
import { stepName, totalGrams } from "../../lib/stock";
import { Button, Card, Muted, RugStatus, SkeinButton } from "../../ui";

/** Больше мотков на карточке не рисуем: остальные видно числом. */
const SKEINS_SHOWN = 10;

type Props = {
  rug: Rug;
  onTake: () => void;
  /** Вернуть часть мотков посреди работы. Если нажали на моток, он уже выбран. */
  onBack: (skeinId?: string) => void;
  /** Сдать всё, что осталось после набивки. */
  onSettle: () => void;
  onTufted: () => void;
};
/** Ковёр на полотне. Главная кнопка подсказывает следующий шаг: взять пряжу, сдать остатки, отметить набитым. */
export function RugCard({ rug: r, onTake, onBack, onSettle, onTufted }: Props) {
  const { s } = useApp();
  const taken = s.skeins.filter((k) => k.rug_id === r.id),
    tufting = r.stage === "tufting",
    hidden = taken.length - SKEINS_SHOWN;
  const next = taken.length
    ? { icon: Scale, label: t("frame.settle"), onClick: onSettle }
    : r.yarn_g
      ? { icon: PackageCheck, label: t("frame.tufted"), onClick: onTufted }
      : { icon: Spool, label: t("frame.take"), onClick: onTake };
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="line-clamp-3 break-words text-lg font-semibold leading-snug">{r.name}</h3>
          <Muted>{size(r)}</Muted>
        </div>
        <span
          className={`shrink-0 rounded-lg px-2 py-1 text-sm font-medium ${tufting ? "bg-raised" : "bg-good/15 text-good"}`}
        >
          {stepName(s, tufting ? "tufting" : "tufted")}
        </span>
      </div>
      <div className="empty:hidden">
        <RugStatus rug={r} />
      </div>
      {taken.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {taken.slice(0, SKEINS_SHOWN).map((k) => (
            <SkeinButton
              key={k.id}
              skein={k}
              yarn={s.yarns.find((y) => y.id === k.yarn_id)!}
              onClick={() => onBack(k.id)}
            />
          ))}
          {hidden > 0 && (
            <button
              type="button"
              aria-label={t("home.moreSkeins", { n: hidden })}
              onClick={() => onBack()}
              className="h-14 min-w-11 rounded-lg bg-raised px-2 font-semibold text-accent hover:bg-accent/15"
            >
              +{hidden}
            </button>
          )}
        </div>
      )}
      <div className="mt-auto text-sm">
        {taken.length > 0 && <div>{t("frame.kit", { n: taken.length, g: totalGrams(taken) })}</div>}
        {r.yarn_g > 0 && <Muted>{t("frame.used", { g: r.yarn_g })}</Muted>}
        {!taken.length && !r.yarn_g && <Muted>{t("frame.noKit")}</Muted>}
      </div>
      {tufting && next.onClick !== onTake && (
        <div className="flex flex-wrap gap-2 *:flex-1">
          <Button
            icon={Plus}
            className="whitespace-nowrap px-3!"
            aria-label={`${t("frame.takeMore")}: ${r.name}`}
            onClick={onTake}
          >
            {t("frame.takeMore")}
          </Button>
          {taken.length > 0 && (
            <Button
              icon={Undo2}
              className="whitespace-nowrap px-3!"
              aria-label={`${t("frame.return")}: ${r.name}`}
              onClick={() => onBack()}
            >
              {t("some.submit")}
            </Button>
          )}
        </div>
      )}
      {tufting && (
        <Button primary icon={next.icon} className="w-full" onClick={next.onClick}>
          {next.label}
        </Button>
      )}
    </Card>
  );
}
