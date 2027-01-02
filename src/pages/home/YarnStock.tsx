import { useState } from "react";
import type { Skein } from "../../../shared/types";
import { lang, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { pieces } from "../../lib/format";
import { isWhole, lightFirst, totalGrams } from "../../lib/stock";
import { kindColor, kindIcon } from "../../lib/icons";
import { links } from "../../lib/links";
import { Card, Muted, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";
import { SkeinGrid } from "./SkeinGrid";
import { YarnBand } from "./YarnBand";

const PLACES = { shelf: "home.inStock", rug: "home.inWork" } as const;
type Place = keyof typeof PLACES;

/** Вся пряжа. Переключатель показывает либо склад полосой цветов, либо мотки, взятые в работу. */
export function YarnStock({ className = "" }: { className?: string }) {
  const { s } = useApp();
  const [place, setPlace] = useState<Place>("shelf");
  const skeinsIn = (k: Place) => s.skeins.filter((x) => x.state === k);
  return (
    <Card className={`flex flex-col ${className}`}>
      {/* Ссылка только стрелка: в блоке свои кнопки. */}
      <Title
        icon={kindIcon.yarn}
        color={kindColor.yarn}
        right={
          <a
            href={links.materials("yarn")}
            aria-label={t("home.toYarn")}
            className="group -my-1 -mr-3 grid size-11 shrink-0 place-items-center rounded-xl hover:bg-raised"
          >
            <LinkArrow />
          </a>
        }
      >
        {t("home.yarn")}
      </Title>
      <div
        role="group"
        aria-label={t("home.yarnPlace")}
        className="relative my-4 grid grid-cols-2 rounded-xl bg-raised p-1"
      >
        {/* Подложка выбранной половины: переезжает, а не появляется на новом месте. */}
        <span
          aria-hidden
          className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg border border-accent bg-tint transition-transform duration-(--motion) ease-(--motion-curve) ${place === "rug" ? "translate-x-full" : ""}`}
        />
        {(Object.keys(PLACES) as Place[]).map((k) => (
          <PlaceButton key={k} label={t(PLACES[k])} skeins={skeinsIn(k)} on={k === place} onClick={() => setPlace(k)} />
        ))}
      </div>
      {/* Не ниже полосы цветов, даже когда в работе пусто. */}
      <div className="flex min-h-40 flex-1 flex-col">
        {place === "shelf" ? <YarnBand /> : <InWork skeins={skeinsIn("rug")} />}
      </div>
    </Card>
  );
}

/** Мотки в работе. Порядок как в шкафу: цвета от светлых к тёмным, у каждого сначала начатые мотки. */
function InWork({ skeins }: { skeins: Skein[] }) {
  const { s } = useApp();
  const list = lightFirst(s.yarns).flatMap((yarn) =>
    skeins
      .filter((k) => k.yarn_id === yarn.id)
      .sort((a, b) => Number(isWhole(a)) - Number(isWhole(b)))
      .map((skein) => ({ skein, yarn })),
  );
  return list.length ? (
    <SkeinGrid list={list} moreHref={links.frames} />
  ) : (
    <div className="m-auto">
      <Muted>{t("home.noWork")}</Muted>
    </div>
  );
}

type PlaceButtonProps = { label: string; skeins: Skein[]; on: boolean; onClick: () => void };
const PlaceButton = ({ label, skeins, on, onClick }: PlaceButtonProps) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className="relative min-h-13 min-w-0 rounded-lg px-2 py-1.5 text-center leading-tight transition hover:bg-ink/5 aria-pressed:[--color-muted:var(--color-tint-muted)]"
  >
    <span className={`block text-xs font-semibold ${on ? "text-accent" : "text-muted"}`}>{label}</span>
    <span className="font-bold">{pieces(skeins.length)}</span>{" "}
    <span className="whitespace-nowrap text-xs text-muted">
      {t("unit.g", { n: totalGrams(skeins).toLocaleString(lang) })}
    </span>
  </button>
);
