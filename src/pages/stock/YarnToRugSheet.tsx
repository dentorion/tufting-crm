import { Calculator, Plus, Scale, Search } from "lucide-react";
import { useState } from "react";
import { canTellUsage } from "../../../shared/domain";
import { compareNames } from "../../../shared/names";
import type { Rug, State, Yarn } from "../../../shared/types";
import { priceLine, withMoreYarn } from "../../../shared/usage";
import { yarnTitle } from "../../../shared/yarn";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, num, today, zl, WHOLE } from "../../lib/format";
import { isYarnOut, rugStepName } from "../../lib/stock";
import { ownUsage } from "../../lib/usage";
import { Button, Field, Muted, Note, Sheet } from "../../ui";
import { NoPrice } from "./RugCost";

/** Почему к расходу ковра нельзя прибавить пряжу. Те же правила проверяет сервер. */
function obstacle(s: State, rug: Rug): Key | undefined {
  if (rug.yarn_g > 0) return "err.usage_recorded";
  if (isYarnOut(s, rug)) return "err.rug_has_yarn";
  return rug.own_cost === null ? undefined : "usage.isSum";
}

type Props = { yarn: Yarn; onClose: () => void };
/** Прибавить пряжу к расходу ковра. Остаток на складе не меняется. */
export function YarnToRugSheet({ yarn, onClose }: Props) {
  const { s, act } = useApp();
  const [rugId, setRugId] = useState<string>(),
    [text, setText] = useState("");
  const rug = s.rugs.find((r) => r.id === rugId);
  if (!rug) return <PickRug onPick={setRugId} onClose={onClose} />;

  const problem = obstacle(s, rug),
    saved = ownUsage(s, rug).lines,
    had = saved.find((x) => x.yarn_id === yarn.id)?.qty ?? 0;
  const added = num(text),
    isReady = added > 0,
    cost = isReady ? priceLine(s, saved, { yarn_id: yarn.id, kind: null, qty: had + added }, today()).cost : 0;
  return (
    <Sheet
      icon={Calculator}
      title={t("usage.toRugOf", { name: rug.name })}
      submit={t("add")}
      submitIcon={Plus}
      disabled={!!problem || !isReady}
      onClose={onClose}
      onSubmit={() => act("usage.save", { rug_id: rug.id, date: today(), ...withMoreYarn(saved, yarn.id, added) })}
    >
      {problem ? (
        <Note danger>{t(problem)}</Note>
      ) : (
        <>
          <Note>{t("usage.toRugHint")}</Note>
          <div className="font-semibold">{yarnTitle(yarn)}</div>
          <Field
            label={t("usage.grams")}
            icon={Scale}
            scale={WHOLE}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {had > 0 && <Muted>{t("usage.was", { was: grams(had), now: isReady ? grams(had + added) : "…" })}</Muted>}
          {isReady && <Muted>{cost === null ? <NoPrice /> : t("usage.adds", { c: zl(cost) })}</Muted>}
        </>
      )}
      <Button className="w-full" onClick={() => setRugId(undefined)}>
        {t("usage.otherRug")}
      </Button>
    </Sheet>
  );
}

/** Сделанных ковров со временем много, поэтому их ищут по названию. */
function PickRug({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const { s } = useApp();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const rugs = s.rugs
    .filter((r) => canTellUsage(r) && r.name.toLowerCase().includes(wanted))
    .sort((a, b) => compareNames(a.name, b.name));
  return (
    <Sheet icon={Calculator} title={t("usage.toRug")} onClose={onClose}>
      <Field
        label={t("usage.findRug")}
        icon={Search}
        type="search"
        required={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        // «Найти» на клавиатуре телефона отправило бы форму и закрыло окно.
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (rugs.length === 1) onPick(rugs[0].id);
        }}
      />
      {!rugs.length && <Muted>{t("usage.noRug")}</Muted>}
      <div>
        {rugs.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onPick(r.id)}
            className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-line py-2 text-left transition last:border-0 hover:bg-tint"
          >
            <span className="min-w-0 break-words font-medium">{r.name}</span>
            <span className="shrink-0 text-sm text-muted">{rugStepName(s, r)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
