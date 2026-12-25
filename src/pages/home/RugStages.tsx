import type { LucideIcon } from "lucide-react";
import type { RugStage } from "../../../shared/domain";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { stepName } from "../../lib/stock";
import { sample } from "./sample";

type Step = {
  label: string;
  icon: LucideIcon;
  count: number;
  /** Подпись и сумма под числом. */
  sum?: { label: Key; grosz: number };
  earned?: boolean;
};

/** Путь ковра слева направо: сколько ковров на каждом этапе. */
export function RugStages() {
  const { s } = useApp();
  const count = (...stages: RugStage[]) => s.rugs.filter((r) => stages.includes(r.stage)).length;
  const listed = s.rugs.filter((r) => r.stage === "ready" && r.listed),
    sold = s.rugs.filter((r) => r.stage === "sold");
  const steps: Step[] = [
    {
      label: t("home.tufting"),
      icon: stageIcon.tufting,
      count: count("tufting", "tufted"),
      sum: { label: "home.costOf", grosz: sample.onCanvasCost },
    },
    { label: stepName(s, "wait_shear"), icon: stageIcon.wait_shear, count: count("wait_shear") },
    { label: stepName(s, "shearing"), icon: stageIcon.shearing, count: count("shearing") },
    {
      label: stepName(s, "ready"),
      icon: stageIcon.ready,
      count: count("ready") - listed.length,
      sum: { label: "home.sumOf", grosz: sample.inStockSum },
    },
    {
      label: stepName(s, "listed"),
      icon: stageIcon.listed,
      count: listed.length,
      sum: { label: "home.sumOf", grosz: listed.reduce((sum, r) => sum + r.list_price!, 0) },
    },
    {
      label: stepName(s, "sold"),
      icon: stageIcon.sold,
      count: sold.length,
      sum: { label: "home.sumOf", grosz: sold.reduce((sum, r) => sum + r.sold_price!, 0) },
      earned: true,
    },
  ];
  return (
    <section
      aria-label={t("stock.rugs")}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3 lg:col-span-full xl:grid-cols-6"
    >
      {steps.map((step) => (
        <StepCell key={step.label} {...step} />
      ))}
    </section>
  );
}

function StepCell({ label, icon: Icon, count, sum, earned }: Step) {
  const iconColor = !count ? "" : earned ? "text-good" : "text-accent";
  return (
    <div className="bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm text-muted">
        <Icon aria-hidden className={`size-4 shrink-0 ${iconColor}`} />
        {label}
      </div>
      <div className={`mt-2 text-4xl font-bold tracking-tight ${count ? "" : "text-muted/60"}`}>{count}</div>
      {sum && (
        <div className="mt-2 text-xs text-muted">
          {t(sum.label)}
          <div className={`text-base font-semibold ${earned && sum.grosz ? "text-good" : "text-ink"}`}>
            {zl(sum.grosz)}
          </div>
        </div>
      )}
    </div>
  );
}
