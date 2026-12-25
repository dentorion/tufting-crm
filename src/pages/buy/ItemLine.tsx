import type { ReactNode } from "react";
import type { BoughtItem, PurchaseItem } from "../../../shared/types";
import { useApp } from "../../lib/api";
import { qty, weight, zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { productOf } from "../../lib/stock";
import { IconTile, Muted, ProductName } from "../../ui";

export const itemsTotal = (items: PurchaseItem[]) => items.reduce((sum, i) => sum + i.total, 0);

type Props = {
  item: BoughtItem;
  /** Приглушить: товар не того вида, который выбран в фильтре. */
  dim?: boolean;
  /** Кнопки справа. */
  children?: ReactNode;
};
/** Строка товара. */
export function ItemLine({ item, dim, children }: Props) {
  const { kind, name, yarn } = productOf(useApp().s, item);
  const unitWeight = item.can_g ?? item.skein_g;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 ${dim ? "opacity-55" : ""}`}>
      <IconTile icon={kindIcon[kind]} />
      <div className="min-w-36 flex-1">
        <ProductName name={name} yarn={yarn} />
        <Muted>
          {qty(kind, item.qty)}
          {unitWeight && ` × ${weight(unitWeight)}`}
        </Muted>
      </div>
      {/* На телефоне рядом с длинным названием места нет: цена и кнопки уходят на строку ниже. */}
      <div className="ml-auto flex items-center gap-3">
        <span className="whitespace-nowrap font-semibold">{zl(item.total)}</span>
        {children}
      </div>
    </div>
  );
}
