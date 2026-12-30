import type { LucideIcon } from "lucide-react";
import { rugCost } from "../../../shared/norms";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today, zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { links, RUG_VIEWS, type RugView } from "../../lib/links";
import { listedSum, platformCounts, rugsAt, salesSum, stepName } from "../../lib/stock";
import { NotCounted } from "../../ui";
import { LinkArrow } from "./LinkCard";

/** Подаренные денег не приносят, их список только на складе. */
const HOME_VIEWS = RUG_VIEWS.filter((view) => view !== "gifted");

type Step = {
  label: string;
  icon: LucideIcon;
  count: number;
  /** Подпись и сумма под числом. null: считать её ещё не умеем. */
  sum?: { label: Key; grosz: number | null };
  earned?: boolean;
  /** Сумма примерная. */
  approx?: boolean;
  /** Где заполнить то, чего не хватает для суммы. */
  fill?: string;
  /** Мелкая строка под суммой. */
  note?: string;
  /** Список этих ковров на складе. */
  href?: string;
};

/** Путь ковра слева направо: сколько ковров на каждом этапе. */
export function RugStages({ className }: { className: string }) {
  const { s } = useApp();
  const listed = listedSum(s),
    onCanvas = rugsAt(s, "tufting", "tufted"),
    // Пока считаем так: одно полотно на раме это один ковёр 80 × 80.
    canvases = new Set(onCanvas.map((r) => r.canvas_id)).size,
    { total } = rugCost(s, today());
  const sums: Partial<Record<RugView, Step["sum"]>> = {
    ready: { label: "home.sumOf", grosz: null },
    listed: {
      label: listed.isExact || listed.grosz === null ? "home.sumOf" : "home.sumFrom",
      grosz: listed.grosz,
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
      count: onCanvas.length,
      sum: { label: "home.costOf", grosz: total === null ? null : canvases * total },
      approx: canvases > 0,
      fill: links.norms,
    },
    ...HOME_VIEWS.map((view) => ({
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

function StepCell({ label, icon: Icon, count, sum, earned, approx, fill, note, href }: Step) {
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
            {sum.grosz === null ? <NotCounted href={fill} /> : `${approx ? "≈ " : ""}${zl(sum.grosz)}`}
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
