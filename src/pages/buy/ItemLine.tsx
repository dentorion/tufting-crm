import type { ReactNode } from "react";
import type { PurchaseItem } from "../../../shared/types";
import { useApp } from "../../lib/api";
import { qty, weight, zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { productOf } from "../../lib/stock";
import { IconTile, Muted, ProductName } from "../../ui";

export const itemsTotal = (items: PurchaseItem[]) => items.reduce((sum, i) => sum + i.total, 0);

/** Строка товара. children: кнопки справа. */
export function ItemLine({ item, children }: { item: PurchaseItem; children?: ReactNode }) {
  const { kind, name, yarn } = productOf(useApp().s, item);
  return (
    <div className="flex items-center gap-3 py-2.5">
      <IconTile icon={kindIcon[kind]} />
      <div className="min-w-0 flex-1">
        <ProductName name={name} yarn={yarn} />
        <Muted>
          {qty(kind, item.qty)}
          {item.can_g && ` × ${weight(item.can_g)}`}
        </Muted>
      </div>
      <span className="whitespace-nowrap font-semibold">{zl(item.total)}</span>
      {children}
    </div>
  );
}
