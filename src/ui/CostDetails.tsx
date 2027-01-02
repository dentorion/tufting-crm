import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { costOfRug, materialsOf } from "../../shared/costs";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { useApp } from "../lib/api";
import { aboutZl, usedQty } from "../lib/format";
import { links } from "../lib/links";
import { kindName } from "../lib/stock";
import { missingNames } from "../lib/usage";
import { NotCounted } from "./basic";
import { KindIcon } from "./KindIcon";

type Props = {
  rug: Rug;
  /** Строки расхода, указанного без списания. */
  children?: ReactNode;
};
/** Себестоимость ковра с рамы: сумма, чего в ней ещё нет, и состав по нажатию. */
export function CostDetails({ rug, children }: Props) {
  const { s } = useApp(),
    cost = costOfRug(s, rug);
  if (!cost) return null;
  const { total, missing, isApprox } = materialsOf(s, rug)!,
    hasNorm = s.rug_norms.some((n) => n.id === "spray");
  return (
    // Карточка на складе нажимается целиком, relative поднимает состав над ссылкой.
    <details className="group/cost relative min-w-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          {t("cost.title")}{" "}
          <span className="whitespace-nowrap font-semibold text-ink">
            {total === null ? <NotCounted /> : aboutZl(total, isApprox)}
          </span>
          {missing.length > 0 && <>, {t("cost.without", { list: missingNames(missing) })}</>}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 transition group-open/cost:rotate-180" />
      </summary>
      <ul className="space-y-2 pb-2 text-ink">
        {cost.lines.map(({ kind, qty, cost, isApprox }) => (
          <li key={kind} className="flex items-start gap-2">
            <KindIcon kind={kind} className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              {kindName(kind)}
              {qty !== null && <span className="text-muted"> · {usedQty(kind, qty)}</span>}
            </span>
            <span className="whitespace-nowrap">{aboutZl(cost, isApprox)}</span>
          </li>
        ))}
        {missing.includes("spray") && (
          <li className="flex items-start gap-2">
            <KindIcon kind="spray" className="mt-0.5 size-4 shrink-0" />
            <span className="min-w-0 flex-1">{kindName("spray")}</span>
            <span className="text-right text-muted">
              {hasNorm ? <NotCounted /> : <NotCounted href={links.norms} />}{" "}
              {t(hasNorm ? "norms.noPrice" : "cost.noNorm")}
            </span>
          </li>
        )}
        {children}
      </ul>
      {isApprox && <p className="pb-2 text-xs">{t("cost.approx")}</p>}
    </details>
  );
}
