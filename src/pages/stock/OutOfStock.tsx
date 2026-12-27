import { ChevronDown, ShoppingCart } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { t } from "../../i18n";
import { Button, ProductName, Row } from "../../ui";
import { BuySheet } from "../buy/BuySheet";
import { RecountMenu } from "./RecountMenu";
import { RecountSheet } from "./RecountSheet";

type Props = { kind: Kind; items: { id: string; name: string; yarn?: Yarn }[] };
/** То, чего на складе больше нет. Свёрнуто, чтобы не мешать имеющемуся, отсюда же можно купить снова или вернуть найденное. */
export function OutOfStock({ kind, items }: Props) {
  const [buying, setBuying] = useState<string | null>(null),
    [recount, setRecount] = useState<string | null>(null);
  return (
    <>
      {items.length > 0 && (
        <details className="group rounded-3xl border border-line bg-surface">
          <summary className="flex min-h-13 cursor-pointer list-none items-center gap-3 rounded-3xl px-4 font-medium text-muted transition hover:text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="flex-1">{t("stock.out", { n: items.length })}</span>
            <ChevronDown aria-hidden className="size-5 shrink-0 transition group-open:rotate-180" />
          </summary>
          <div className="border-t border-line px-4 sm:px-5">
            {items.map(({ id, name, yarn }) => (
              <Row key={id}>
                <div className="min-w-0 flex-1">
                  <ProductName name={name} yarn={yarn} />
                </div>
                <Button icon={ShoppingCart} aria-label={t("stock.buyItem", { name })} onClick={() => setBuying(id)}>
                  {t("stock.buy")}
                </Button>
                <RecountMenu name={name} onRecount={() => setRecount(id)} />
              </Row>
            ))}
          </div>
        </details>
      )}
      {recount && <RecountSheet kind={kind} id={recount} onClose={() => setRecount(null)} />}
      {buying && <BuySheet purchase={null} firstKind={kind} firstId={buying} onClose={() => setBuying(null)} />}
    </>
  );
}
