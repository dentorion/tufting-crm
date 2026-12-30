import type { GlueCan } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, pieces, weight } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { cansOf, inStock, newCanGroups, openCans, outOfStock } from "../../lib/stock";
import { Card, Muted } from "../../ui";
import { OutOfStock } from "./OutOfStock";
import { StockRow } from "./StockRow";
import { useStockSheets } from "./useStockSheets";

/** Клей-основа: сколько банок и граммов есть, какие банки начаты. */
export function GlueShelf() {
  const { s } = useApp();
  const { buttons, sheet } = useStockSheets("glue");
  const list = inStock(s, "glue"),
    out = outOfStock(s, "glue");
  return (
    <>
      <Card>
        {!list.length && <Muted>{t(out.length ? "stock.none" : "empty")}</Muted>}
        {list.map((m) => {
          const cans = cansOf(s, m.id);
          return (
            <StockRow key={m.id} icon={kindIcon.glue} title={m.name} buttons={buttons(m)}>
              <div className="text-lg font-bold">{t("glue.stock", { n: pieces(cans.length), g: grams(m.qty) })}</div>
              <CanList cans={cans} />
            </StockRow>
          );
        })}
      </Card>
      <OutOfStock kind="glue" items={out} />
      {sheet}
    </>
  );
}

const CanList = ({ cans }: { cans: GlueCan[] }) => (
  <Muted>
    {openCans(cans).map((c) => (
      <div key={c.id}>{t("glue.canOpen", { left: grams(c.left_g), full: weight(c.full_g) })}</div>
    ))}
    {newCanGroups(cans).map((group) => (
      <div key={group[0].id}>{t("glue.canNew", { n: group.length, w: weight(group[0].full_g) })}</div>
    ))}
  </Muted>
);
