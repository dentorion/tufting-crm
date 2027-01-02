import { Check, Plus, Scale, Spool, Undo2 } from "lucide-react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { area, size } from "../../lib/format";
import { skeinsAt, stepName, totalGrams } from "../../lib/stock";
import { Button, Card, CostDetails, Muted, RugAds, RugPhoto, RugStatus, SkeinButton } from "../../ui";
import { RugMenu } from "./RugMenu";
import { YarnHint } from "./YarnHint";

/** Больше мотков на карточке не рисуем: остальные видно числом. */
const SKEINS_SHOWN = 10;

type Props = {
  rug: Rug;
  onTake: () => void;
  /** Вернуть часть мотков посреди работы. Если нажали на моток, он уже выбран. */
  onBack: (skeinId?: string) => void;
  /** Сдать всё, что осталось после набивки. */
  onSettle: () => void;
};
/** Ковёр на полотне. Главная кнопка подсказывает следующий шаг: взять пряжу или сдать остатки.
 *  Дальше полотно клеят целиком, поэтому после сдачи у ковра шагов нет. */
export function RugCard({ rug: r, onTake, onBack, onSettle }: Props) {
  const { s } = useApp();
  const taken = skeinsAt(s, r),
    tufting = r.stage === "tufting",
    hasMockup = !!s.canvases.find((c) => c.id === r.canvas_id)?.mockup,
    settled = !taken.length && r.yarn_g > 0,
    hidden = taken.length - SKEINS_SHOWN;
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <div className="flex items-start justify-between gap-3">
          <RugPhoto rug={r} />
          <h3 className="line-clamp-3 min-w-0 flex-1 break-words text-lg font-semibold leading-snug">{r.name}</h3>
          <RugMenu rug={r} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className={`rounded-lg px-2 py-1 text-sm font-medium ${tufting ? "bg-raised" : "bg-good/15 text-good"}`}
          >
            {stepName(s, tufting ? "tufting" : "tufted")}
          </span>
          <Muted>{[size(r), r.area_cm2 && area(r.area_cm2)].filter(Boolean).join(" · ")}</Muted>
        </div>
      </div>
      <div className="empty:hidden">
        <RugAds rug={r} />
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
              className="h-14 min-w-11 rounded-lg bg-raised px-2 font-semibold text-accent hover:bg-tint"
            >
              +{hidden}
            </button>
          )}
        </div>
      )}
      <div className="mt-auto text-sm">
        {taken.length > 0 && <div>{t("frame.kit", { n: taken.length, g: totalGrams(taken) })}</div>}
        {r.yarn_g > 0 && <Muted>{t("frame.used", { g: r.yarn_g })}</Muted>}
        {settled && tufting && (
          <div className="flex items-center gap-1.5 text-good">
            <Check aria-hidden className="size-4" />
            {t("frame.settled")}
          </div>
        )}
        {!taken.length && !r.yarn_g && <Muted>{t("frame.noKit")}</Muted>}
        <div className="text-muted">
          <CostDetails rug={r} />
          {tufting && hasMockup && <YarnHint rug={r} />}
        </div>
      </div>
      {tufting && (taken.length > 0 || settled) && (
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
      {tufting && taken.length > 0 && (
        <Button primary icon={Scale} className="w-full" onClick={onSettle}>
          {t("frame.settle")}
        </Button>
      )}
      {tufting && !taken.length && !settled && (
        <Button primary icon={Spool} className="w-full" onClick={onTake}>
          {t("frame.take")}
        </Button>
      )}
    </Card>
  );
}
