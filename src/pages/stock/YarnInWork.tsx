import { Undo2 } from "lucide-react";
import { useState } from "react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { totalGrams } from "../../lib/stock";
import { Button, Card, Muted, Row, SkeinButton } from "../../ui";
import { BackYarnSheet } from "../frame/BackYarnSheet";

/** Пряжа, которая сейчас у ковров. Её можно вернуть на склад, не заходя на «Раму». */
export function YarnInWork() {
  const { s } = useApp();
  const [back, setBack] = useState<{ rug: Rug; picked?: string[] } | null>(null);
  const rugs = s.rugs
    .map((rug) => ({ rug, skeins: s.skeins.filter((k) => k.rug_id === rug.id) }))
    .filter((x) => x.skeins.length);
  if (!rugs.length && !back) return null;
  return (
    <>
      {rugs.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold">{t("home.inWork")}</h2>
          {rugs.map(({ rug, skeins }) => (
            <Row key={rug.id}>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3">
                <div className="min-w-32 flex-1 break-words font-medium">
                  {rug.name}
                  <Muted>{t("frame.kit", { n: skeins.length, g: totalGrams(skeins) })}</Muted>
                </div>
                <Button icon={Undo2} onClick={() => setBack({ rug })}>
                  {t("frame.return")}
                </Button>
                <div className="flex w-full flex-wrap gap-2">
                  {skeins.map((k) => (
                    <SkeinButton
                      key={k.id}
                      skein={k}
                      yarn={s.yarns.find((y) => y.id === k.yarn_id)!}
                      onClick={() => setBack({ rug, picked: [k.id] })}
                    />
                  ))}
                </div>
              </div>
            </Row>
          ))}
        </Card>
      )}
      {back && <BackYarnSheet {...back} onClose={() => setBack(null)} />}
    </>
  );
}
