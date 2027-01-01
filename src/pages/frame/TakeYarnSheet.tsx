import { Frame as FrameIcon, PackageOpen, Spool } from "lucide-react";
import { useState } from "react";
import type { Rug, Yarn } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { frameOf, shelfSkeins, totalGrams } from "../../lib/stock";
import { Cabinet, Muted, Select, Sheet } from "../../ui";

/** rugs: на какой ковёр можно взять, при одном выбирать нечего. yarn: только эту пряжу. */
type Props = { rugs: Rug[]; yarn?: Yarn; onClose: () => void };
/** Взять мотки со склада на ковёр. */
export function TakeYarnSheet({ rugs, yarn, onClose }: Props) {
  const { s, act } = useApp();
  const [chosen, setChosen] = useState(() => {
    const own = yarn ? shelfSkeins(s, yarn.id) : [];
    return new Set(own.length === 1 ? [own[0].id] : []);
  });
  const [rugId, setRugId] = useState(""),
    // Пока окно открыто, ковров могло стать меньше: единственный выбран сам.
    rug = rugs.length === 1 ? rugs[0] : rugs.find((r) => r.id === rugId);
  // Пока окно открыто, моток мог взять другой человек.
  const skeins = s.skeins.filter((k) => k.state === "shelf" && chosen.has(k.id)),
    picked = new Set(skeins.map((k) => k.id));
  return (
    <Sheet
      icon={Spool}
      title={[t("frame.take"), rugs.length === 1 && rug?.name].filter(Boolean).join(": ")}
      submit={t("frame.take")}
      disabled={!!yarn && !picked.size}
      onClose={onClose}
      onSubmit={() => act("skein.take", { rug_id: rug?.id, skein_ids: [...picked] })}
    >
      {yarn && <Muted>{t("frame.takeHint")}</Muted>}
      {rugs.length > 1 && (
        <Select
          label={t("frame.rug")}
          icon={FrameIcon}
          required
          value={rug?.id ?? ""}
          onChange={(e) => setRugId(e.target.value)}
        >
          <option value="">{t("frame.pickRug")}</option>
          {rugs.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {frameOf(s, r)?.name}
            </option>
          ))}
        </Select>
      )}
      {s.skeins.some((k) => k.state === "shelf" && (!yarn || k.yarn_id === yarn.id)) ? (
        <Cabinet
          yarns={yarn ? [yarn] : s.yarns}
          skeins={s.skeins}
          order={yarn ? "color" : undefined}
          picked={picked}
          onPick={setChosen}
        />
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
