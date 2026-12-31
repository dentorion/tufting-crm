import { ClipboardCheck, Hash, Plus, Scale, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Kind } from "../../../shared/domain";
import { glueIn } from "../../../shared/glue";
import type { Material } from "../../../shared/types";
import { foundCost } from "../../../shared/prices";
import { yarnName } from "../../../shared/yarn";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { exact, grams, num, pieces, sign, usedQty, weight, zl } from "../../lib/format";
import { knownYarns, shelfSkeins, unitsOf, usualUnitG } from "../../lib/stock";
import { Button, CommentField, Confirm, Field, IconButton, Muted, Note, Sheet, YarnSelect } from "../../ui";
import { AmountFields, useAmount } from "./Amount";

/** id: пряжа или материал. Без него пряжу выбирают в окне. */
type Props = { kind: Kind; id?: string; onClose: () => void };
/** «Пересчитать остаток»: человек вводит, сколько есть на самом деле, разницу находит приложение. */
export function RecountSheet({ kind, id, onClose }: Props) {
  const { s } = useApp();
  if (kind === "yarn") return <YarnRecount id={id} onClose={onClose} />;
  const material = s.materials.find((m) => m.id === id)!;
  return kind === "glue" ? (
    <GlueRecount material={material} onClose={onClose} />
  ) : (
    <SimpleRecount material={material} onClose={onClose} />
  );
}

type FrameProps = {
  kind: Kind;
  /** Что пересчитывают: по нему находим цену излишка. */
  what: Parameters<typeof foundCost>[1];
  name: string;
  /** Сколько записано: числом и словами. */
  had: number;
  hadText: string;
  /** Сколько насчитали. NaN: ещё не ввели. */
  now: number;
  isSame: boolean;
  /** Что-то закончилось совсем и пропадёт со склада. */
  isGone: boolean;
  error?: string;
  body: object;
  /** Выбор пряжи над остатком. */
  picker?: ReactNode;
  children: ReactNode;
  onClose: () => void;
};
/** Общая часть окна: что в приложении, что на самом деле, разница и подтверждение, если что-то пропадает. */
function RecountFrame(props: FrameProps) {
  const { kind, what, name, had, hadText, now, isSame, isGone, error, body, picker, children, onClose } = props;
  const { s, act } = useApp();
  const [comment, setComment] = useState(""),
    [confirming, setConfirming] = useState(false);
  const save = () => act("stock.recount", { ...body, comment: comment.trim() });
  const diff = now - had,
    found = diff > 0 ? foundCost(s, what, diff) : null;
  const recorded = <div className="font-medium text-ink">{t("recount.had", { q: hadText })}</div>;
  if (confirming)
    return (
      <Confirm
        title={now ? t("recount.partGone") : t("recount.gone", { name })}
        submit={t("recount.drop")}
        onClose={() => setConfirming(false)}
        onConfirm={async () => {
          await save();
          onClose();
        }}
      >
        <Note danger>{t("recount.goneHint", { had: usedQty(kind, had), now: usedQty(kind, now) })}</Note>
      </Confirm>
    );
  return (
    <Sheet
      icon={ClipboardCheck}
      title={picker ? t("recount.do") : `${t("recount.do")}: ${name}`}
      disabled={isSame || !!error || Number.isNaN(now)}
      onClose={onClose}
      onSubmit={async () => {
        if (!isGone) return save();
        setConfirming(true);
        return "stay";
      }}
    >
      {picker}
      {recorded}
      {children}
      {error ? (
        <Note danger>{error}</Note>
      ) : isSame ? (
        <Note>{t("recount.same")}</Note>
      ) : (
        !Number.isNaN(now) && (
          <Note danger={diff < 0}>
            {t("recount.diff", { d: sign(diff) + usedQty(kind, Math.abs(diff)) })}
            <div>
              {found !== null
                ? t("recount.more", { c: zl(found) })
                : t(diff < 0 ? "recount.less" : diff > 0 ? "recount.moreFree" : "recount.moved")}
            </div>
          </Note>
        )
      )}
      <CommentField value={comment} onChange={(e) => setComment(e.target.value)} />
    </Sheet>
  );
}

/** Полотно, ткань, спрей, палочки и инструменты: одно число. */
function SimpleRecount({ material: m, onClose }: { material: Material; onClose: () => void }) {
  const amount = useAmount(m.kind),
    { q } = amount;
  return (
    <RecountFrame
      kind={m.kind}
      what={{ material: m }}
      name={m.name}
      had={m.qty}
      hadText={usedQty(m.kind, m.qty)}
      now={q}
      // Площадь на экране округлена до сотых: то же число значит, что всё сходится.
      isSame={usedQty(m.kind, q) === usedQty(m.kind, m.qty)}
      isGone={q === 0}
      body={{ material_id: m.id, was: m.qty, now: q }}
      onClose={onClose}
    >
      <AmountFields value={amount} label={t("recount.now", { u: t(`u.${m.kind}`) })} />
    </RecountFrame>
  );
}

/** Нетронутые мотки или банки считают штуками, каждую начатую взвешивают. */
function useUnits(kind: "yarn" | "glue", id: string) {
  const { s } = useApp();
  // Храним только то, что человек исправил: остальное берём из свежих данных.
  const [edits, setEdits] = useState<Partial<Record<string, string>>>({}),
    [added, setAdded] = useState<string[]>([]);
  const units = unitsOf(s, kind, id),
    opened = units.filter((u) => !u.isWhole),
    fullWeights = [...new Set([...units.filter((u) => u.isWhole).map((u) => u.full_g), usualUnitG(s, kind, id)])];

  const whole = fullWeights.map((full_g) => {
    const was = units.filter((u) => u.isWhole && u.full_g === full_g).length,
      text = edits[full_g] ?? String(was);
    return { full_g, was, text, now: exact(text) };
  });
  const open = opened.map((u) => {
    // Банку взвешивают вместе с пластиком, если его вес уже известен.
    const text = edits[u.id] ?? String(u.left_g + (u.tare_g ?? 0)),
      now = num(text),
      { error, net } = glueIn(u, now);
    return { ...u, text, now, net, error: kind === "glue" ? error : undefined };
  });
  const extra = added.map((x) => num(x)),
    sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const total = sum([...whole.map((x) => x.full_g * x.now), ...open.map((u) => u.net), ...extra]);
  const wrong = open.find((u) => u.error)?.error;
  return {
    whole,
    open,
    added,
    setAdded,
    edit: (key: string | number, text: string) => setEdits({ ...edits, [key]: text }),
    clear: () => {
      setEdits({});
      setAdded([]);
    },
    frame: {
      kind,
      had: sum(units.map((u) => u.left_g)),
      hadText: `${pieces(units.length)}, ${grams(sum(units.map((u) => u.left_g)))}`,
      now: total,
      isSame: !added.length && whole.every((x) => x.now === x.was) && open.every((u) => u.net === u.left_g),
      isGone: open.some((u) => u.net === 0) || total === 0,
      error: wrong && t(`err.${wrong}`),
      body: {
        whole: whole.map(({ full_g, was, now }) => ({ full_g, was, now })),
        open: open.map((u) => ({ id: u.id, was: u.left_g, now: u.now })),
        added: extra,
      },
    },
  };
}
type Units = ReturnType<typeof useUnits>;

const words = {
  yarn: { whole: "recount.skeins", open: "recount.skein", add: "recount.addSkein", hint: "recount.skeinHint" },
  glue: { whole: "recount.cans", open: "recount.can", add: "recount.addCan", hint: "recount.canHint" },
} as const satisfies Record<string, Record<string, Key>>;

function UnitFields({ kind, units }: { kind: "yarn" | "glue"; units: Units }) {
  const { whole, open, added, setAdded, edit } = units,
    text = words[kind];
  return (
    <>
      {whole.map((x) => (
        <Field
          key={x.full_g}
          label={t(text.whole, { w: weight(x.full_g) })}
          icon={Hash}
          inputMode="numeric"
          value={x.text}
          onChange={(e) => edit(x.full_g, e.target.value)}
        />
      ))}
      {open.map((u) => (
        <div key={u.id} className="space-y-1.5">
          <Field
            label={t(u.tare_g ? "recount.canGross" : text.open, { g: grams(u.left_g) })}
            icon={Scale}
            inputMode="numeric"
            value={u.text}
            onChange={(e) => edit(u.id, e.target.value)}
          />
          {!!u.tare_g && !u.error && u.net >= 0 && (
            <Muted>{t("recount.canNet", { tare: grams(u.tare_g), net: grams(u.net) })}</Muted>
          )}
        </div>
      ))}
      {added.map((x, i) => (
        <div key={i} className="flex items-end gap-1">
          <div className="min-w-0 flex-1">
            <Field
              label={t(kind === "yarn" ? "recount.newSkein" : "recount.newCan")}
              icon={Scale}
              inputMode="numeric"
              value={x}
              onChange={(e) => setAdded(added.map((y, n) => (n === i ? e.target.value : y)))}
            />
          </div>
          <IconButton
            danger
            icon={Trash2}
            label={t("recount.removeAdded")}
            onClick={() => setAdded(added.filter((_, n) => n !== i))}
          />
        </div>
      ))}
      <Button icon={Plus} className="w-full" onClick={() => setAdded([...added, ""])}>
        {t(text.add)}
      </Button>
      <Muted>{t(text.hint)}</Muted>
    </>
  );
}

function YarnRecount({ id, onClose }: { id?: string; onClose: () => void }) {
  const { s } = useApp();
  const yarns = knownYarns(s, id);
  const [picked, setPicked] = useState(() => id ?? (yarns.find((y) => shelfSkeins(s, y.id).length) ?? yarns[0]).id);
  const units = useUnits("yarn", picked),
    inWork = s.skeins.filter((k) => k.yarn_id === picked && k.state === "rug").length;
  const yarn = s.yarns.find((y) => y.id === picked)!;
  const picker = !id && (
    <YarnSelect
      yarns={yarns}
      value={picked}
      onPick={(id) => {
        setPicked(id);
        units.clear();
      }}
    />
  );
  return (
    <RecountFrame
      {...units.frame}
      what={{ yarn }}
      name={yarnName(yarn)}
      body={{ yarn_id: picked, ...units.frame.body }}
      picker={picker}
      onClose={onClose}
    >
      {inWork > 0 && <Muted>{t("recount.inWork", { n: inWork })}</Muted>}
      <UnitFields kind="yarn" units={units} />
    </RecountFrame>
  );
}

function GlueRecount({ material: m, onClose }: { material: Material; onClose: () => void }) {
  const units = useUnits("glue", m.id);
  return (
    <RecountFrame
      {...units.frame}
      what={{ material: m }}
      name={m.name}
      body={{ material_id: m.id, ...units.frame.body }}
      onClose={onClose}
    >
      <UnitFields kind="glue" units={units} />
    </RecountFrame>
  );
}
