import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { Profit } from "../../../shared/profit";
import { t } from "../../i18n";
import { aboutZl, zl } from "../../lib/format";
import { missingNames } from "../../lib/usage";
import { NotCounted } from "../../ui";

/** «Прибыль: 120,00 zł» рядом с ценой. Состав открывается ниже, во всю ширину карточки. */
type ButtonProps = { profit: Profit; isOpen: boolean; onToggle: () => void };
export const ProfitButton = ({ profit: { total, isApprox }, isOpen, onToggle }: ButtonProps) => (
  // Нажимается 44 px, а строка обычной высоты.
  <button
    type="button"
    aria-expanded={isOpen}
    onClick={onToggle}
    className="relative -my-3 py-3 text-left hover:text-ink"
  >
    {t("profit.title")}{" "}
    <span className="whitespace-nowrap">
      {total === null ? (
        <NotCounted />
      ) : (
        <b className={total < 0 ? "text-danger" : "text-ink"}>{aboutZl(total, isApprox)}</b>
      )}
      <ChevronDown aria-hidden className={`ml-1 inline size-4 transition ${isOpen ? "rotate-180" : ""}`} />
    </span>
  </button>
);

const Line = ({ name, note, children }: { name: string; note?: string; children: ReactNode }) => (
  <li className="flex items-start gap-3">
    <span className="min-w-0 flex-1">
      {name}
      {note && <span className="text-muted">, {note}</span>}
    </span>
    <span className="whitespace-nowrap">{children}</span>
  </li>
);

/** Из чего сложилась прибыль. */
export function ProfitLines({ profit: { price, materials, fee, shipping, ads, total, isApprox } }: { profit: Profit }) {
  const missing = materials?.missing ?? [],
    notes = [
      materials?.isMemory && t("profit.memory"),
      missing.length > 0 && t("profit.without", { list: missingNames(missing) }),
    ].filter(Boolean);
  const paid = (sum: number | null) =>
    sum === null ? <span className="text-muted">{t("profit.notSet")}</span> : aboutZl(0 - sum);
  return (
    <ul className="my-2 space-y-1.5 rounded-xl bg-raised p-3 text-ink">
      <Line name={t("profit.price")}>{zl(price)}</Line>
      <Line name={t("profit.materials")} note={materials ? notes.join(", ") : t("profit.noCost")}>
        {materials ? aboutZl(0 - materials.total!, materials.isApprox) : <NotCounted />}
      </Line>
      <Line name={t("profit.fee")}>{paid(fee)}</Line>
      <Line name={t("profit.shipping")}>{paid(shipping)}</Line>
      <Line name={t("profit.ads")}>{aboutZl(0 - ads)}</Line>
      <li className="flex justify-between gap-3 border-t border-line pt-1.5 font-semibold">
        <span>{t("profit.total")}</span>
        <span className="whitespace-nowrap">{total === null ? <NotCounted /> : aboutZl(total, isApprox)}</span>
      </li>
    </ul>
  );
}
