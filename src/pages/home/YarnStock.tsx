import { Spool } from "lucide-react";
import { useState } from "react";
import type { Skein } from "../../../shared/types";
import { lang, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { pieces } from "../../lib/format";
import { isWhole, lightFirst, totalGrams } from "../../lib/stock";
import { links } from "../../lib/links";
import { Card, Muted, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";
import { SkeinGrid } from "./SkeinGrid";

/** Два списка пряжи. more: где посмотреть его целиком. */
const lists = {
  shelf: { label: "home.inStock", empty: "home.noStock", more: links.materials("yarn") },
  rug: { label: "home.inWork", empty: "home.noWork", more: links.frames },
} as const;
type ListName = keyof typeof lists;

const bigGrams = (n: number) => t("unit.g", { n: n.toLocaleString(lang) });

/** Вся пряжа мотками. Переключатель сверху показывает либо склад, либо то, что взято в работу. */
export function YarnStock() {
  const { s } = useApp();
  const [name, setName] = useState<ListName>("shelf");
  const inList = (k: ListName) => s.skeins.filter((x) => x.state === k);
  const skeins = inList(name);
  // Порядок как в шкафу: цвета от светлых к тёмным, у каждого сначала начатые мотки.
  const list = lightFirst(s.yarns).flatMap((yarn) =>
    skeins
      .filter((k) => k.yarn_id === yarn.id)
      .sort((a, b) => Number(isWhole(a)) - Number(isWhole(b)))
      .map((skein) => ({ skein, yarn })),
  );
  return (
    <Card className="flex flex-col @half:col-span-full @min-[46rem]:col-span-3">
      {/* Ссылка только стрелка: в блоке свои кнопки. */}
      <Title
        icon={Spool}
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
      <div className="my-4 flex gap-2">
        {(Object.keys(lists) as ListName[]).map((k) => (
          <ListButton key={k} label={t(lists[k].label)} skeins={inList(k)} on={k === name} onClick={() => setName(k)} />
        ))}
      </div>
      {list.length ? (
        <SkeinGrid key={name} list={list} moreHref={lists[name].more} />
      ) : (
        <div className="grid flex-1 place-items-center py-4 text-center">
          <Muted>{t(lists[name].empty)}</Muted>
        </div>
      )}
    </Card>
  );
}

type ListButtonProps = { label: string; skeins: Skein[]; on: boolean; onClick: () => void };
const ListButton = ({ label, skeins, on, onClick }: ListButtonProps) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className="min-h-13 min-w-0 rounded-xl border border-transparent bg-raised px-3 py-1.5 text-left leading-tight transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-tint"
  >
    <span className={`block text-xs ${on ? "text-accent" : "text-muted"}`}>{label}</span>
    <span className="font-bold">{pieces(skeins.length)}</span>{" "}
    <span className="whitespace-nowrap text-xs text-muted">{bigGrams(totalGrams(skeins))}</span>
  </button>
);
