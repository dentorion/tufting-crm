import { PackageMinus } from "lucide-react";
import { useState } from "react";
import type { GlueCan } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, pieces, weight } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { newCanGroups, openCans } from "../../lib/stock";
import { Button, Card, IconTile, Muted, Row } from "../../ui";
import { WriteOffSheet } from "./WriteOffSheet";

/** Клей-основа: сколько банок и граммов есть, какие банки начаты. */
export function GlueShelf() {
  const { s } = useApp();
  const [writeOff, setWriteOff] = useState(false);
  const list = s.materials.filter((m) => m.kind === "glue");
  return (
    <>
      <Card>
        {!list.length && <Muted>{t("empty")}</Muted>}
        {list.map((m) => {
          const cans = s.glue_cans.filter((c) => c.material_id === m.id);
          return (
            <Row key={m.id}>
              <IconTile icon={kindIcon.glue} />
              <div className="min-w-0 flex-1 break-words font-medium">
                {m.name}
                <div className={`text-lg font-bold ${cans.length ? "" : "text-accent"}`}>
                  {t("glue.stock", { n: pieces(cans.length), g: grams(m.qty) })}
                </div>
                <CanList cans={cans} />
              </div>
              {cans.length > 0 && (
                <Button
                  icon={PackageMinus}
                  aria-label={t("off.doItem", { name: m.name })}
                  onClick={() => setWriteOff(true)}
                >
                  {t("off.do")}
                </Button>
              )}
            </Row>
          );
        })}
      </Card>
      {writeOff && <WriteOffSheet target={{ kind: "glue" }} onClose={() => setWriteOff(false)} />}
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
