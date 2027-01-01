import { Calculator, ClipboardCheck, Pencil, Spool } from "lucide-react";
import { useState } from "react";
import type { Yarn } from "../../../shared/types";
import { yarnTitle } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, pieces } from "../../lib/format";
import { links } from "../../lib/links";
import { rugsAt, shelfSkeins, totalGrams } from "../../lib/stock";
import { Button, Muted, Sheet, SkeinRow, SmallButton } from "../../ui";
import { TakeYarnSheet } from "../frame/TakeYarnSheet";
import { ColorSheet } from "../more/lists/ColorSheet";
import { RecountSheet } from "./RecountSheet";
import { YarnToRugSheet } from "./YarnToRugSheet";

/** Одна пряжа со склада: сколько её и что с ней можно сделать. */
export function YarnSheet({ yarn: opened, onClose }: { yarn: Yarn; onClose: () => void }) {
  const { s } = useApp();
  // Пряжу могли изменить отсюда же.
  const yarn = s.yarns.find((y) => y.id === opened.id) ?? opened;
  const [step, setStep] = useState<"take" | "usage" | "recount" | "edit" | null>(null);
  const skeins = shelfSkeins(s, yarn.id),
    rugs = rugsAt(s, "tufting");
  if (step === "take") return <TakeYarnSheet rugs={rugs} yarn={yarn} onClose={onClose} />;
  if (step === "usage") return <YarnToRugSheet yarn={yarn} onClose={onClose} />;
  if (step === "recount") return <RecountSheet kind="yarn" id={yarn.id} onClose={onClose} />;
  // После правки остаёмся у этой пряжи: сразу видно, что получилось.
  if (step === "edit") return <ColorSheet yarn={yarn} body={{ id: yarn.id }} onClose={() => setStep(null)} />;
  return (
    <Sheet icon={Spool} title={yarnTitle(yarn)} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-raised p-3.5">
        <SkeinRow all yarn={yarn} skeins={skeins} className="flex flex-wrap gap-1.5 *:w-8" />
        <span className="font-semibold">
          {pieces(skeins.length)}, {grams(totalGrams(skeins))}
        </span>
        <span className="ml-auto">
          <SmallButton icon={Pencil} text={t("zone.change")} onClick={() => setStep("edit")} />
        </span>
      </div>
      <div className="space-y-2">
        <Button primary icon={Spool} className="w-full" disabled={!rugs.length} onClick={() => setStep("take")}>
          {t("yarn.take")}
        </Button>
        {!rugs.length && (
          <Muted>
            {t("yarn.noRug")}{" "}
            <a href={links.frame("")} className="font-semibold text-accent underline underline-offset-4">
              {t("yarn.toFrame")}
            </a>
          </Muted>
        )}
      </div>
      <Button icon={Calculator} className="w-full" onClick={() => setStep("usage")}>
        {t("usage.toRug")}
      </Button>
      <Button icon={ClipboardCheck} className="w-full" onClick={() => setStep("recount")}>
        {t("recount.do")}
      </Button>
    </Sheet>
  );
}
