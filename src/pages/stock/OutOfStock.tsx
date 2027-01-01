import { ChevronDown, ShoppingCart } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { t } from "../../i18n";
import { ProductName, SmallButton } from "../../ui";
import { BuySheet } from "../buy/BuySheet";
import { RecountSheet } from "./RecountSheet";
import { RecountButton, StockRow } from "./StockRow";

type Props = { kind: Kind; items: { id: string; name: string; yarn?: Yarn }[]; isOpen?: boolean };
/** То, чего на складе больше нет. Свёрнуто, чтобы не мешать имеющемуся, отсюда же можно купить снова или вернуть найденное.
 *  isOpen: сразу развернуть. */
export function OutOfStock({ kind, items, isOpen = false }: Props) {
  const [buying, setBuying] = useState<string | null>(null),
    [recount, setRecount] = useState<string | null>(null);
  return (
    <>
      {items.length > 0 && (
        <details key={String(isOpen)} open={isOpen} className="group rounded-3xl border border-line bg-surface">
          <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-3xl px-4 font-medium text-muted transition hover:text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">{t("stock.out", { n: items.length })}</span>
            <ChevronDown aria-hidden className="size-5 shrink-0 transition group-open:rotate-180" />
          </summary>
          <div className="border-t border-line px-4 sm:px-5">
            {items.map(({ id, name, yarn }) => (
              <StockRow
                key={id}
                title={<ProductName name={name} yarn={yarn} />}
                buttons={
                  <>
                    <SmallButton
                      iconOnly
                      icon={ShoppingCart}
                      text={t("stock.buy")}
                      label={t("stock.buyItem", { name })}
                      onClick={() => setBuying(id)}
                    />
                    <RecountButton name={name} onClick={() => setRecount(id)} />
                  </>
                }
              />
            ))}
          </div>
        </details>
      )}
      {recount && <RecountSheet kind={kind} id={recount} onClose={() => setRecount(null)} />}
      {buying && <BuySheet purchase={null} firstKind={kind} firstId={buying} onClose={() => setBuying(null)} />}
    </>
  );
}
