import { Check, Link, Search, Unlink } from "lucide-react";
import { useState } from "react";
import { isFinished } from "../../../../shared/domain";
import { compareNames, isAlikeName, plainName } from "../../../../shared/names";
import type { Ad, Rug, State } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { day, size } from "../../../lib/format";
import { goneOn, rugStepName } from "../../../lib/stock";
import { Button, Field, Muted, Sheet } from "../../../ui";

/** «Проданные · 25.06.2026 · 80 × 80 см»: так различают ковры с одинаковым названием. */
const about = (s: State, r: Rug) =>
  [rugStepName(s, r), goneOn(r) && day(goneOn(r)), size(r)].filter(Boolean).join(" · ");

/** Ковёр из приложения: поиск по названию и список. Предлагаем готовые и всё, что дальше.
 *  like: название, вписанное в рекламу, похожие на него ковры стоят первыми. */
type RugPickerProps = { value?: string | null; like?: string; onPick: (id: string) => void };
export function RugPicker({ value, like = "", onPick }: RugPickerProps) {
  const { s } = useApp();
  const [query, setQuery] = useState("");
  const rugs = s.rugs
      .filter((r) => (isFinished(r) || r.id === value) && plainName(r.name).includes(plainName(query)))
      .sort((a, b) => compareNames(a.name, b.name)),
    alike = query || !like ? [] : rugs.filter((r) => isAlikeName(r.name, like)),
    rest = rugs.filter((r) => !alike.includes(r));
  const list = (items: Rug[]) => (
    <ul className="grid gap-2">
      {items.map((r) => (
        <li key={r.id}>
          <button
            type="button"
            aria-pressed={r.id === value}
            onClick={() => onPick(r.id)}
            className="group flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-raised px-3 py-2 text-left transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-tint"
          >
            <span className="min-w-0 flex-1">
              <span className="block break-words font-medium">{r.name}</span>
              <Muted>{about(s, r)}</Muted>
            </span>
            <Check aria-hidden className="hidden size-5 shrink-0 text-accent group-aria-pressed:block" />
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="space-y-4">
      <Field
        label={t("ad.findRug")}
        icon={Search}
        type="search"
        required={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // Enter в поиске не должен отправить всю форму.
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      />
      {alike.length > 0 && (
        <div className="space-y-2">
          <Muted>{t("ad.alike", { name: like })}</Muted>
          {list(alike)}
          <div className="pt-2">
            <Muted>{t("ad.otherRugs")}</Muted>
          </div>
        </div>
      )}
      {list(rest)}
      {!rugs.length && <Muted>{t("filter.none")}</Muted>}
    </div>
  );
}

/** Выбор ковра прямо из записи: нажатие сразу сохраняет. */
export function AdRugSheet({ ad, onClose }: { ad: Ad; onClose: () => void }) {
  const { s, act } = useApp();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const rug = s.rugs.find((r) => r.id === ad.rug_id);
  const save = async (change: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await change();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Sheet icon={Link} title={rug ? t("ad.changeRug") : t("ad.chooseRug")} onClose={onClose}>
      <p role="alert" className="text-sm font-medium text-danger empty:hidden">
        {error}
      </p>
      {rug && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
          <div className="min-w-0">
            <div className="break-words font-semibold">{rug.name}</div>
            <Muted>{about(s, rug)}</Muted>
          </div>
          <Button icon={Unlink} disabled={busy} onClick={() => save(() => act("ad.unlink", { ad_id: ad.id }))}>
            {t("ad.unlink")}
          </Button>
        </div>
      )}
      <RugPicker
        value={ad.rug_id}
        like={rug ? undefined : ad.rug_name}
        onPick={(rug_id) => (rug_id === ad.rug_id ? onClose() : save(() => act("ad.link", { ad_id: ad.id, rug_id })))}
      />
    </Sheet>
  );
}
