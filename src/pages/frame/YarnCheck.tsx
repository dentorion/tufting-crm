import { type LucideIcon, Scale, TriangleAlert } from "lucide-react";
import { useState } from "react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams } from "../../lib/format";
import { totalGrams } from "../../lib/stock";
import { Button, Muted, Note, Row, Sheet } from "../../ui";
import { ReturnYarnSheet } from "./ReturnYarnSheet";

/** Названия через запятую: «Луна», «Мстители». */
export const rugNames = (rugs: Rug[]) => rugs.map((r) => `«${r.name}»`).join(", ");

type YarnOutSheetProps = { icon: LucideIcon; title: string; rugs: Rug[]; onClose: () => void };
/** Дальше нельзя, пока пряжа не сдана: у каких ковров, и сразу кнопка сдачи. После неё окно открывается снова. */
export function YarnOutSheet({ icon, title, rugs, onClose }: YarnOutSheetProps) {
  const { s } = useApp();
  const [settling, setSettling] = useState<Rug | null>(null);
  if (settling) return <ReturnYarnSheet rug={settling} onClose={() => setSettling(null)} />;
  return (
    <Sheet icon={icon} title={title} onClose={onClose}>
      <Note icon={TriangleAlert}>{t("frame.yarnOut")}</Note>
      <div>
        {rugs.map((r) => (
          <Row key={r.id}>
            <div className="min-w-0 flex-1 break-words font-medium">
              {r.name}
              <Muted>{grams(totalGrams(s.skeins.filter((k) => k.rug_id === r.id)))}</Muted>
            </div>
            <Button icon={Scale} aria-label={`${t("frame.settle")}: ${r.name}`} onClick={() => setSettling(r)}>
              {t("frame.settle")}
            </Button>
          </Row>
        ))}
      </div>
    </Sheet>
  );
}

/** Предупреждение: на ковёр ни разу не брали пряжу. Продолжать можно. */
export function NeverYarn({ rugs }: { rugs: Rug[] }) {
  const never = rugs.filter((r) => !r.yarn_g);
  if (!never.length) return null;
  return (
    <Note danger icon={TriangleAlert}>
      {t("frame.neverYarn", { rugs: rugNames(never) })}
    </Note>
  );
}
