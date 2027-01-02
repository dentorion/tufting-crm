import { Minus, Plus, Scale, Warehouse } from "lucide-react";
import { useState } from "react";
import { settle } from "../../../shared/returns";
import type { Rug, Skein, Yarn } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, num, WHOLE } from "../../lib/format";
import { isWhole, skeinsAt } from "../../lib/stock";
import { Field, Muted, Note, Select, Sheet, SkeinIcon, Stepper, Checkbox } from "../../ui";

/** Что вернулось с ковра у одного вида пряжи. skip: эту пряжу пока не сдают, она остаётся у ковра. */
type Back = { whole: number; left: string[]; toRug: string; skip: boolean };
const nothing: Back = { whole: 0, left: [""], toRug: "", skip: false };

/** Пустое поле и ноль значат одно: остатка нет. */
const leftGrams = (b: Back) =>
  b.left
    .filter((x) => x.trim())
    .map((x) => num(x))
    .filter((g) => g !== 0);

/** all: полотно закончено, пряжа больше не нужна ни одному его ковру. Сдают всё и только на склад. */
type ReturnYarnSheetProps = { rug: Rug; all?: boolean; onClose: () => void };
/** Сдать пряжу, когда ковёр набит. По каждому виду вводят только то, что вернулось, остальное ушло в ковёр. */
export function ReturnYarnSheet({ rug, all, onClose }: ReturnYarnSheetProps) {
  const { s, act } = useApp();
  const [backs, setBacks] = useState<Record<string, Back>>({});
  // Мотки одной пряжи могут весить по-разному. Их сдают отдельно, иначе неясно, какой из целых вернулся.
  const groups = s.yarns.flatMap((yarn) => {
    const taken = skeinsAt(s, rug).filter((k) => k.yarn_id === yarn.id),
      weights = [...new Set(taken.map((k) => k.full_g))];
    return weights.map((full_g) => ({
      id: `${yarn.id} ${full_g}`,
      yarn,
      full_g,
      name: weights.length > 1 ? `${yarnName(yarn)}, ${grams(full_g)}` : yarnName(yarn),
      taken: taken.filter((k) => k.full_g === full_g),
    }));
  });
  const others = all
    ? []
    : s.rugs.filter((r) => r.canvas_id === rug.canvas_id && r.id !== rug.id && r.stage === "tufting");
  const save = async () => {
    const chosen = groups.map((g) => ({ ...g, ...(backs[g.id] ?? nothing) })).filter((x) => !x.skip);
    if (!chosen.length) throw new Error(t("ret.nothing"));
    await act("skein.return", {
      rug_id: rug.id,
      yarns: chosen.map((b) => ({
        yarn_id: b.yarn.id,
        full_g: b.full_g,
        whole: b.whole,
        left: leftGrams(b),
        to_rug_id: b.toRug || null,
      })),
    });
  };
  return (
    <Sheet
      icon={Scale}
      title={`${t("frame.settle")}: ${rug.name}`}
      submit={t("frame.settle")}
      onClose={onClose}
      onSubmit={save}
    >
      <Note>{t("ret.hint")}</Note>
      {groups.map(({ id, yarn, name, taken }) => (
        <YarnBack
          key={id}
          yarn={yarn}
          name={name}
          taken={taken}
          otherRugs={others}
          canSkip={!all && groups.length > 1}
          value={backs[id] ?? nothing}
          onChange={(b) => setBacks({ ...backs, [id]: b })}
        />
      ))}
    </Sheet>
  );
}

type YarnBackProps = {
  yarn: Yarn;
  name: string;
  taken: Skein[];
  otherRugs: Rug[];
  canSkip: boolean;
  value: Back;
  onChange: (b: Back) => void;
};
function YarnBack({ yarn, name, taken, otherRugs, canSkip, value, onChange }: YarnBackProps) {
  const whole = taken.filter(isWhole).length,
    started = taken.filter((k) => !isWhole(k)).map((k) => grams(k.weight_g));
  const set = (patch: Partial<Back>) => onChange({ ...value, ...patch }),
    setLeft = (i: number, text: string) => set({ left: value.left.map((x, n) => (n === i ? text : x)) });
  const canAddLeft = value.left.every((x) => x.trim()) && value.whole + value.left.length < taken.length;
  return (
    <div
      role="group"
      aria-label={name}
      className="space-y-3 rounded-xl border-flow p-3.5 has-[[data-skip]:checked]:opacity-60"
    >
      <div className="flex flex-wrap items-center gap-x-3">
        <SkeinIcon hex={yarn.hex} part={1} count={`×${taken.length}`} className="h-14 w-10" />
        <div className="min-w-28 flex-1 break-words font-medium">
          {name}
          <Muted>
            {[
              whole > 0 && t("ret.takenWhole", { n: whole }),
              started.length > 0 && t("ret.takenOpen", { g: started.join(", ") }),
            ]
              .filter(Boolean)
              .join(", ")}
          </Muted>
        </div>
        {canSkip && (
          <Checkbox
            className="shrink-0 gap-2 text-sm text-muted"
            data-skip
            checked={value.skip}
            onChange={(e) => set({ skip: e.target.checked })}
          >
            {t("ret.skip")}
          </Checkbox>
        )}
      </div>
      {!value.skip && (
        <>
          {whole > 0 && (
            <Stepper label={t("ret.whole")} value={value.whole} max={whole} onChange={(n) => set({ whole: n })} />
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
            {value.left.map((text, i) => (
              <Field
                key={i}
                label={t(i ? "ret.leftMore" : "ret.left")}
                icon={Scale}
                scale={WHOLE}
                required={false}
                placeholder={t("sale.ifAny")}
                value={text}
                onChange={(e) => setLeft(i, e.target.value)}
              />
            ))}
            {canAddLeft && (
              <button
                type="button"
                onClick={() => set({ left: [...value.left, ""] })}
                className="flex min-h-12 items-center gap-1.5 self-end text-left text-sm font-semibold text-accent"
              >
                <Plus aria-hidden className="size-4 shrink-0" />
                {t("ret.addLeft")}
              </button>
            )}
          </div>
          {otherRugs.length > 0 && (value.whole > 0 || leftGrams(value).length > 0) && (
            <Select
              label={t("ret.to")}
              icon={Warehouse}
              value={value.toRug}
              onChange={(e) => set({ toRug: e.target.value })}
            >
              <option value="">{t("ret.shelf")}</option>
              {otherRugs.map((r) => (
                <option key={r.id} value={r.id}>
                  {t("ret.toRug", { n: r.name })}
                </option>
              ))}
            </Select>
          )}
          <Spent taken={taken} value={value} />
        </>
      )}
    </div>
  );
}

/** Расход до нажатия: столько спишется на ковёр. */
function Spent({ taken, value }: { taken: Skein[]; value: Back }) {
  const left = leftGrams(value),
    result = left.every((g) => g > 0) ? settle(taken, value.whole, left) : null;
  const problem = !result ? t("err.bad_input") : result.error ? t(`err.${result.error}`) : null;
  const spent = result && !result.error ? result.used : 0;
  return (
    <p
      aria-live="polite"
      className={`flex items-center gap-2 border-t border-line pt-3 text-sm font-medium ${problem ? "text-danger" : ""}`}
    >
      <Minus aria-hidden className={`size-4 shrink-0 ${problem ? "" : "text-accent"}`} />
      {problem ?? t("ret.spent", { g: spent })}
    </p>
  );
}
