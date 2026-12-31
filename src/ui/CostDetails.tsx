import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { costOfRug } from "../../shared/costs";
import { fullSum } from "../../shared/norms";
import { sumOf } from "../../shared/sum";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { useApp } from "../lib/api";
import { listOf, usedQty, zl } from "../lib/format";
import { links } from "../lib/links";
import { kindName } from "../lib/stock";
import { NotCounted } from "./basic";
import { KindIcon } from "./KindIcon";

type Props = {
  rug: Rug;
  /** Расход, указанный без списания: стоимость и строки. Без него пряжу берём только со склада. */
  own?: { total: number | null; children: ReactNode };
};
/** Себестоимость ковра с рамы: сумма, чего в ней ещё нет, и состав по нажатию. */
export function CostDetails({ rug, own }: Props) {
  const { s } = useApp(),
    cost = costOfRug(s, rug);
  if (!cost) return null;
  const missing = cost.missing.filter((kind) => !(own && kind === "yarn")),
    total = fullSum([sumOf(cost.lines, (x) => x.cost), own ? own.total : 0]),
    hasNorm = s.rug_norms.some((n) => n.id === "spray"),
    isApprox = cost.lines.some((x) => x.isApprox);
  return (
    // Карточка на складе нажимается целиком, relative поднимает состав над ссылкой.
    <details className="group/cost relative min-w-0">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          {t("cost.title")}{" "}
          <span className="whitespace-nowrap font-semibold text-ink">
            {total === null ? <NotCounted /> : (isApprox ? "≈ " : "") + zl(total)}
          </span>
          {missing.length > 0 && <>, {t("cost.without", { list: listOf(missing.map((x) => t(`cost.no.${x}`))) })}</>}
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
            <span className="whitespace-nowrap">{(isApprox ? "≈ " : "") + zl(cost)}</span>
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
        {own?.children}
      </ul>
      {isApprox && <p className="pb-2 text-xs">{t("cost.approx")}</p>}
    </details>
  );
}
