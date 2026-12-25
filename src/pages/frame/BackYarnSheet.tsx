import { Minus, Undo2 } from "lucide-react";
import { useState } from "react";
import type { Rug, Skein } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num } from "../../lib/format";
import { lightFirst } from "../../lib/stock";
import { Field, Muted, Note, Sheet, SkeinButton } from "../../ui";

type Props = {
  rug: Rug;
  /** Мотки, которые выбраны сразу: на них нажали в карточке. */
  picked?: string[];
  onClose: () => void;
};
/** Вернуть отдельные мотки посреди работы. Невыбранные остаются у ковра. Для сдачи в конце есть ReturnYarnSheet. */
export function BackYarnSheet({ rug, picked = [], onClose }: Props) {
  const { s, act } = useApp();
  const [ids, setIds] = useState(new Set(picked)),
    [weighing, setWeighing] = useState(false),
    [weights, setWeights] = useState<Record<string, string>>({});
  const colors = lightFirst(s.yarns)
    .map((yarn) => ({ yarn, skeins: s.skeins.filter((k) => k.rug_id === rug.id && k.yarn_id === yarn.id) }))
    .filter((c) => c.skeins.length);
  const chosen = colors.flatMap((c) => c.skeins.filter((k) => ids.has(k.id)).map((skein) => ({ skein, ...c })));
  const typed = (k: Skein) => (weighing ? weights[k.id] : undefined) ?? String(k.weight_g),
    left = (k: Skein) => num(typed(k));
  const spent = chosen.reduce((sum, { skein }) => sum + skein.weight_g - left(skein), 0),
    wrong = chosen.some(({ skein }) => !(typed(skein).trim() && left(skein) >= 0 && left(skein) <= skein.weight_g));
  const toggle = (list: Skein[], on: boolean) => {
    const next = new Set(ids);
    for (const k of list) on ? next.add(k.id) : next.delete(k.id);
    setIds(next);
  };
  return (
    <Sheet
      icon={Undo2}
      title={`${t("frame.return")}: ${rug.name}`}
      submit={t("some.submit")}
      submitIcon={Undo2}
      onClose={onClose}
      onSubmit={() => {
        if (!chosen.length) throw new Error(t("some.nothing"));
        const skeins = chosen.map(({ skein }) => ({ skein_id: skein.id, weight_g: left(skein) }));
        return act("skein.back", { rug_id: rug.id, skeins });
      }}
    >
      <Note>{t("some.hint")}</Note>
      {colors.map(({ yarn, skeins }) => {
        const all = skeins.every((k) => ids.has(k.id));
        return (
          <div key={yarn.id} role="group" aria-label={yarnName(yarn)}>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-words font-medium">{yarnName(yarn)}</span>
              {skeins.length > 1 && (
                <button
                  type="button"
                  onClick={() => toggle(skeins, !all)}
                  className="min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-accent hover:bg-raised"
                >
                  {t(all ? "some.none" : "some.all")}
                </button>
              )}
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              {skeins.map((k) => (
                <SkeinButton
                  key={k.id}
                  skein={k}
                  yarn={yarn}
                  pressed={ids.has(k.id)}
                  onClick={() => toggle([k], !ids.has(k.id))}
                />
              ))}
            </div>
          </div>
        );
      })}
      {chosen.length > 0 && (
        <>
          <label className="flex min-h-11 items-center gap-3 border-t border-line pt-3">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-accent"
              checked={weighing}
              onChange={(e) => setWeighing(e.target.checked)}
            />
            <span>
              {t("some.used")}
              <Muted>{t("some.usedHint")}</Muted>
            </span>
          </label>
          {weighing && (
            <div className="grid grid-cols-2 gap-3">
              {chosen.map(({ skein, yarn }) => (
                <Field
                  key={skein.id}
                  name="w"
                  label={t("some.left", { name: yarn.color, g: skein.weight_g })}
                  inputMode="numeric"
                  value={typed(skein)}
                  onChange={(e) => setWeights({ ...weights, [skein.id]: e.target.value })}
                />
              ))}
            </div>
          )}
          <p
            aria-live="polite"
            className={`flex items-center gap-2 text-sm font-medium ${wrong ? "text-danger" : spent ? "" : "text-good"}`}
          >
            <Minus aria-hidden className="size-4 shrink-0" />
            {wrong ? t("err.weight_too_big") : spent ? t("ret.spent", { g: spent }) : t("some.untouched")}
          </p>
        </>
      )}
    </Sheet>
  );
}
