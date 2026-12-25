import { useState } from "react";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { rugsOf } from "../../lib/stock";
import { Card, ErrorText, Muted } from "../../ui";
import { BackYarnSheet } from "./BackYarnSheet";
import { RugCard } from "./RugCard";
import { ReturnYarnSheet } from "./ReturnYarnSheet";
import { TakeYarnSheet } from "./TakeYarnSheet";

/** Ковры на полотне: пряжа и набивка. */
export function CanvasWork({ canvas }: { canvas: Canvas }) {
  const { s } = useApp(),
    { error, run } = useRun();
  const [open, setOpen] = useState<{ sheet: "take" | "back" | "settle"; rug: Rug; picked?: string[] } | null>(null);
  const close = () => setOpen(null);
  const rugs = rugsOf(s, canvas);
  if (!rugs.length)
    return (
      <Card className="space-y-2 py-8 text-center">
        <h2 className="text-lg font-semibold">{t("frame.noRugs")}</h2>
        <Muted>{t("frame.noRugsHint")}</Muted>
      </Card>
    );
  return (
    <div className="min-w-0 space-y-4">
      <ErrorText>{error}</ErrorText>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-4">
        {rugs.map((r) => (
          <RugCard
            key={r.id}
            rug={r}
            onTake={() => setOpen({ sheet: "take", rug: r })}
            onBack={(id) => setOpen({ sheet: "back", rug: r, picked: id ? [id] : [] })}
            onSettle={() => setOpen({ sheet: "settle", rug: r })}
            onTufted={() => run("rug.tufted", { rug_id: r.id })}
          />
        ))}
      </div>
      {open?.sheet === "take" && <TakeYarnSheet rug={open.rug} onClose={close} />}
      {open?.sheet === "back" && <BackYarnSheet rug={open.rug} picked={open.picked} onClose={close} />}
      {open?.sheet === "settle" && <ReturnYarnSheet rug={open.rug} onClose={close} />}
    </div>
  );
}
