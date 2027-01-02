import { Calculator, ChevronDown, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { materialsOf, takenFor } from "../../../shared/costs";
import { canTellUsage, isEntered, isGone } from "../../../shared/domain";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, usedQty, zl } from "../../lib/format";
import { missingNames, ownUsage } from "../../lib/usage";
import { CostDetails, IconButton, Muted, NotCounted, ProductName } from "../../ui";

/** Себестоимость ковра: с рамы вместе с долей полотна и клея, посчитанная по указанному расходу или по памяти. onEdit открывает окно расхода.
 *  Ковёр внесли без расхода: прочерк, а у ушедшего пусто, у него прочерк стоит рядом с ценой. */
export function RugCost({ rug, onEdit }: { rug: Rug; onEdit: () => void }) {
  const { s } = useApp();
  const { lines } = ownUsage(s, rug);
  if (rug.own_cost !== null) return <Editable onEdit={onEdit}>{t("usage.memory", { c: zl(rug.own_cost) })}</Editable>;
  if (!isEntered(rug))
    return lines.length ? (
      <Editable onEdit={onEdit}>
        <CostDetails rug={rug}>
          <UsageLines lines={lines} />
        </CostDetails>
      </Editable>
    ) : (
      <CostDetails rug={rug} />
    );
  const known = materialsOf(s, rug);
  if (known) {
    const missing = known.missing.filter((kind) => kind === "yarn" || kind === "backing");
    return (
      <Editable onEdit={onEdit}>
        <details className="group/cost min-w-0">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 hover:text-ink [&::-webkit-details-marker]:hidden">
            <span>
              {t("usage.cost")} {known.total === null ? <NotCounted /> : zl(known.total)}
              {missing.length > 0 && <>, {t("cost.without", { list: missingNames(missing) })}</>}
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 transition group-open/cost:rotate-180" />
          </summary>
          <ul className="space-y-1.5 pb-2 text-ink">
            <UsageLines lines={lines} />
            {takenFor(s, rug).map(({ kind, qty, cost }) => (
              <li key={kind}>
                {t(`kind.${kind}`)}
                <Muted>
                  {usedQty(kind, qty!)} · {zl(cost)} · {t("usage.taken")}
                </Muted>
              </li>
            ))}
          </ul>
        </details>
      </Editable>
    );
  }
  return isGone(rug) ? null : (
    <div>
      {t("cost.title")} <NotCounted />
    </div>
  );
}

const UsageLines = ({ lines }: Pick<ReturnType<typeof ownUsage>, "lines">) =>
  lines.map((x) => (
    <li key={x.id}>
      <ProductName name={x.name} yarn={x.yarn} />
      <Muted>
        {usedQty(x.use, x.qty)} · {x.cost === null ? <NoPrice canPrice={x.canPrice} /> : zl(x.cost)}
        {x.priced_on && <> · {t("usage.pricedOn", { d: day(x.priced_on) })}</>}
      </Muted>
    </li>
  ));

/** Кнопка, пока расхода нет ни со склада, ни указанного. */
export function AddUsage({ rug, onClick }: { rug: Rug; onClick: () => void }) {
  const { s } = useApp();
  const isKnown = rug.yarn_g > 0 || rug.own_cost !== null || ownUsage(s, rug).lines.length > 0;
  if (isKnown || !canTellUsage(rug)) return null;
  return (
    <button
      type="button"
      title={t("rug.noCostWhy")}
      onClick={onClick}
      className="relative inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm first:-ml-3 font-semibold text-accent transition hover:bg-tint active:scale-[.98]"
    >
      <Calculator aria-hidden className="size-4" />
      {t("usage.add")}
    </button>
  );
}

/** Карточка ковра с рамы нажимается целиком, relative поднимает своё над ссылкой. */
const Editable = ({ onEdit, children }: { onEdit: () => void; children: ReactNode }) => (
  <div className="relative flex items-start gap-1">
    <div className="flex min-h-11 min-w-0 items-center">{children}</div>
    <IconButton icon={Pencil} label={t("usage.edit")} onClick={onEdit} />
  </div>
);

/** Красный прочерк и почему нет суммы. canPrice: цена появилась после записи. */
export const NoPrice = ({ canPrice = false }: { canPrice?: boolean }) => (
  <>
    <NotCounted /> {t(canPrice ? "usage.canPrice" : "norms.noPrice")}
  </>
);
