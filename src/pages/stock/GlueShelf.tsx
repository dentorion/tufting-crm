import type { GlueCan } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, pieces, weight } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { cansOf, inStock, newCanGroups, openCans, outOfStock } from "../../lib/stock";
import { Card, IconTile, Muted, Row } from "../../ui";
import { OutOfStock } from "./OutOfStock";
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
            <Row key={m.id}>
              <IconTile icon={kindIcon.glue} />
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-44 flex-1 break-words font-medium">
                  {m.name}
                  <div className="text-lg font-bold">
                    {t("glue.stock", { n: pieces(cans.length), g: grams(m.qty) })}
                  </div>
                  <CanList cans={cans} />
                </div>
                <div className="flex items-center gap-2">{buttons(m)}</div>
              </div>
            </Row>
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
