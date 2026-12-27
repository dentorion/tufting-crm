import { PackageOpen, Spool } from "lucide-react";
import { useState } from "react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { totalGrams } from "../../lib/stock";
import { Cabinet, Muted, Sheet } from "../../ui";

/** Взять мотки со склада на ковёр. */
export function TakeYarnSheet({ rug, onClose }: { rug: Rug; onClose: () => void }) {
  const { s, act } = useApp();
  const [chosen, setChosen] = useState(new Set<string>());
  // Пока окно открыто, моток мог взять другой человек.
  const skeins = s.skeins.filter((k) => k.state === "shelf" && chosen.has(k.id)),
    picked = new Set(skeins.map((k) => k.id));
  return (
    <Sheet
      icon={Spool}
      title={`${t("frame.take")}: ${rug.name}`}
      submit={t("frame.take")}
      onClose={onClose}
      onSubmit={() => act("skein.take", { rug_id: rug.id, skein_ids: [...picked] })}
    >
      {s.skeins.some((k) => k.state === "shelf") ? (
        <Cabinet yarns={s.yarns} skeins={s.skeins} picked={picked} onPick={setChosen} />
      ) : (
        <Muted>{t("frame.noYarn")}</Muted>
      )}
      <p aria-live="polite" className="flex items-center gap-2 rounded-xl bg-raised p-3.5 font-semibold">
        <PackageOpen aria-hidden className="size-[18px] text-accent" />
        {t("frame.taken", { n: picked.size, g: totalGrams(skeins) })}
      </p>
    </Sheet>
  );
}
