import { CircleHelp, Package, PackageMinus, Palette } from "lucide-react";
import { useState } from "react";
import { isCloth, isWeighed, type Kind, UNIT, WRITEOFF_REASONS } from "../../../shared/domain";
import type { GlueCan, Skein, State, Yarn } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, today, usedQty, weight } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { BUY_KINDS, cansOf, inStock, isWhole, newCanGroups, openCans, shelfSkeins, totalGrams } from "../../lib/stock";
import { Button, CommentField, Field, KindOptions, Note, Select, Sheet } from "../../ui";
import { AmountFields, useAmount } from "./Amount";

/** Что можно списать. of: пряжа или материал, к которому это относится. body — чем это называется в запросе. */
type Option = { id: string; of: string; label: string; have: number; body: object };

const skeinOption = (id: string, yarn: Yarn, note: string, skeins: Skein[]): Option => ({
  id,
  of: yarn.id,
  label: `${yarnName(yarn)}: ${note}`,
  have: totalGrams(skeins),
  body: { skein_ids: skeins.map((k) => k.id) },
});

/** Начатые мотки выбирают по одному, целые одного цвета списываются вместе. */
function yarnOptions(s: State): Option[] {
  return s.yarns.flatMap((y) => {
    const skeins = shelfSkeins(s, y.id),
      whole = skeins.filter(isWhole),
      started = skeins.filter((k) => !isWhole(k));
    return [
      ...(whole.length ? [skeinOption(y.id, y, t("off.whole", { n: whole.length }), whole)] : []),
      ...started.map((k) => skeinOption(k.id, y, t("off.open"), [k])),
    ];
  });
}

const canOption = (name: string, note: string, cans: GlueCan[]): Option => ({
  id: cans[0].id,
  of: cans[0].material_id,
  label: `${name}: ${note}`,
  have: cans.reduce((sum, c) => sum + c.left_g, 0),
  body: { can_ids: cans.map((c) => c.id) },
});

/** Начатую банку выбирают отдельно, новые одного веса списываются вместе. */
function glueOptions(s: State): Option[] {
  return inStock(s, "glue").flatMap((m) => {
    const cans = cansOf(s, m.id);
    return [
      ...openCans(cans).map((c) => canOption(m.name, t("off.openCan"), [c])),
      ...newCanGroups(cans).map((g) => canOption(m.name, t("glue.canNew", { n: g.length, w: weight(g[0].full_g) }), g)),
    ];
  });
}

const optionsOf = (s: State, kind: Kind): Option[] =>
  kind === "yarn"
    ? yarnOptions(s)
    : kind === "glue"
      ? glueOptions(s)
      : inStock(s, kind).map((m) => ({ id: m.id, of: m.id, label: m.name, have: m.qty, body: { material_id: m.id } }));

/** Что выбрано сначала. of: у чего нажали «Списать». */
const firstOption = (s: State, kind: Kind, of?: string) => optionsOf(s, kind).find((o) => !of || o.of === of)?.id ?? "";

/** id: пряжа или материал, у которого нажали кнопку. */
type Props = { target?: { kind: Kind; id?: string }; onClose: () => void };
/** Окно ручного списания. Вместо отдельного подтверждения само показывает, сколько спишется и что останется. */
export function WriteOffSheet({ target, onClose }: Props) {
  const { s, act } = useApp();
  const [kind, setKind] = useState<Kind>(
      () => target?.kind ?? BUY_KINDS.find((k) => optionsOf(s, k).length) ?? "canvas",
    ),
    // Выбор закреплён: если это уже списал другой человек, другой материал на его место не встанет.
    [picked, setPicked] = useState(() => firstOption(s, kind, target?.id));
  const amount = useAmount(kind),
    { q, clear } = amount;
  const options = optionsOf(s, kind),
    item = options.find((o) => o.id === picked);
  const cloth = isCloth(kind);
  const save = async (f: Record<string, string>) => {
    if (!item) return;
    if (!(q > 0)) throw new Error(t("err.bad_input"));
    if (q > item.have) throw new Error(t("err.not_enough"));
    await act("stock.writeoff", {
      ...item.body,
      qty: q,
      date: f.date,
      reason: f.reason,
      comment: f.comment.trim(),
    });
  };
  return (
    <Sheet
      danger
      icon={PackageMinus}
      submitIcon={PackageMinus}
      title={t("off.add")}
      submit={t("off.do")}
      onClose={onClose}
      onSubmit={item ? save : undefined}
    >
      <Select
        label={t("f.material")}
        icon={kindIcon[kind]}
        value={kind}
        onChange={(e) => {
          const next = e.target.value as Kind;
          setKind(next);
          setPicked(firstOption(s, next));
          clear();
        }}
      >
        <KindOptions kinds={BUY_KINDS} />
      </Select>
      {item ? (
        <>
          <Select
            label={t(kind === "yarn" ? "off.which" : kind === "glue" ? "glue.can" : "f.name")}
            icon={kind === "yarn" ? Palette : Package}
            value={item.id}
            onChange={(e) => {
              setPicked(e.target.value);
              clear();
            }}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}, {usedQty(kind, o.have)}
              </option>
            ))}
          </Select>
          <AmountFields value={amount} label={t("off.qty", { u: isWeighed(kind) ? t("off.g") : t(`u.${kind}`) })}>
            <Button
              className="min-h-12 whitespace-nowrap"
              onClick={() => amount.setAmount(decimal(item.have / UNIT[kind]))}
            >
              {t("off.everything", { q: usedQty(kind, item.have) })}
            </Button>
          </AmountFields>
          <Result kind={kind} q={q} have={item.have} />
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
            {/* Обрезки бывают у полотна и ткани. У клея или инструмента причину надо выбрать самому. */}
            <Select
              key={String(cloth)}
              required
              label={t("off.reason")}
              name="reason"
              icon={CircleHelp}
              defaultValue={cloth ? "scraps" : ""}
            >
              {!cloth && <option value="">{t("off.pickReason")}</option>}
              {WRITEOFF_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`off.reason.${r}`)}
                </option>
              ))}
            </Select>
            <Field label={t("f.date")} name="date" type="date" max={today()} defaultValue={today()} />
          </div>
          <CommentField />
        </>
      ) : (
        <Note>{t("off.nothing")}</Note>
      )}
    </Sheet>
  );
}

/** Итог до нажатия: сколько есть, сколько спишется и сколько останется. */
function Result({ kind, q, have }: { kind: Kind; q: number; have: number }) {
  const text = (n: number) => usedQty(kind, n);
  if (!(q > 0)) return <Note>{t("off.now", { q: text(have) })}</Note>;
  return (
    <Note danger>
      {q > have
        ? t("off.tooMuch", { q: text(q), have: text(have) })
        : t("off.result", { q: text(q), left: text(have - q) })}
    </Note>
  );
}
