import type { LucideIcon } from "lucide-react";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { links, RUG_VIEWS, type RugView } from "../../lib/links";
import { isOnePrice, listingsOf, lowestPrice, platformCounts, rugsAt, salesSum, stepName } from "../../lib/stock";
import { LinkArrow } from "./LinkCard";
import { sample } from "./sample";

type Step = {
  label: string;
  icon: LucideIcon;
  count: number;
  /** Подпись и сумма под числом. */
  sum?: { label: Key; grosz: number };
  earned?: boolean;
  /** Мелкая строка под суммой. */
  note?: string;
  /** Список этих ковров на складе. */
  href?: string;
};

/** Путь ковра слева направо: сколько ковров на каждом этапе. */
export function RugStages({ className }: { className: string }) {
  const { s } = useApp();
  const listed = rugsAt(s, "listed"),
    onCanvas = rugsAt(s, "tufting", "tufted").length;
  const sums: Partial<Record<RugView, Step["sum"]>> = {
    ready: { label: "home.sumOf", grosz: sample.inStockSum },
    listed: {
      label: listed.every((r) => isOnePrice(listingsOf(s, r))) ? "home.sumOf" : "home.sumFrom",
      grosz: listed.reduce((sum, r) => sum + lowestPrice(s, r), 0),
    },
    sold: { label: "home.sumOf", grosz: salesSum(rugsAt(s, "sold")) },
  };
  const listedNote = platformCounts(s)
    .map(({ name, n }) => `${name ?? t("rug.noPlatform")}\u00a0·\u00a0${n}`)
    .join(", ");
  const steps: Step[] = [
    {
      label: t("home.tufting"),
      icon: stageIcon.tufting,
      count: onCanvas,
      sum: { label: "home.costOf", grosz: onCanvas ? sample.onCanvasCost : 0 },
    },
    ...RUG_VIEWS.map((view) => ({
      label: stepName(s, view),
      icon: stageIcon[view],
      count: rugsAt(s, view).length,
      sum: sums[view],
      earned: view === "sold",
      note: view === "listed" ? listedNote : undefined,
      href: links.rugs(view),
    })),
  ];
  return (
    <section
      aria-label={t("stock.rugs")}
      className={`grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line @half:grid-cols-3 @wide:grid-cols-6 ${className}`}
    >
      {steps.map((step) => (
        <StepCell key={step.label} {...step} />
      ))}
    </section>
  );
}

function StepCell({ label, icon: Icon, count, sum, earned, note, href }: Step) {
  const iconColor = !count ? "" : earned ? "text-good" : "text-accent";
  const content = (
    <>
      <div className="flex items-center gap-2 text-sm text-muted">
        <Icon aria-hidden className={`size-4 shrink-0 ${iconColor}`} />
        {label}
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className={`text-4xl font-bold tracking-tight ${count ? "" : "text-muted/60"}`}>{count}</span>
        {href && <LinkArrow />}
      </div>
      {sum && (
        <div className="mt-2 text-xs text-muted">
          {t(sum.label)}
          <div className={`text-base font-semibold ${earned && sum.grosz ? "text-good" : "text-ink"}`}>
            {zl(sum.grosz)}
          </div>
        </div>
      )}
      {note && <div className="mt-1 break-words text-xs text-muted">{note}</div>}
    </>
  );
  // Строки общие на весь ряд: числа стоят на одной высоте и под длинным названием этапа.
  const look = "row-span-4 grid grid-rows-subgrid gap-y-0 bg-surface p-4 @half:p-5 @wide:p-4";
  // Рамка фокуса внутри: снаружи её срезает край блока.
  return href ? (
    <a href={href} className={`group transition -outline-offset-2! hover:bg-raised ${look}`}>
      {content}
    </a>
  ) : (
    <div className={look}>{content}</div>
  );
}
