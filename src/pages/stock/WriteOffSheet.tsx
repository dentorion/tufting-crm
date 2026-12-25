import {
  CircleHelp,
  Grid2x2,
  Hash,
  MoveHorizontal,
  MoveVertical,
  Package,
  PackageMinus,
  Palette,
  Ruler,
} from "lucide-react";
import { useState } from "react";
import { isCloth, isWeighed, type Kind, MAX_LENGTH, UNIT, WRITEOFF_REASONS } from "../../../shared/domain";
import type { GlueCan, Skein, State, Yarn } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, num, today, usedQty, weight } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock, isWhole, newCanGroups, openCans, shelfSkeins, STOCK_KINDS, totalGrams } from "../../lib/stock";
import { Button, Choice, Field, KindOptions, Note, Select, Sheet } from "../../ui";

const kinds: Kind[] = [...STOCK_KINDS, "tool"];

/** Что можно списать. body — чем это называется в запросе. */
type Option = { id: string; label: string; have: number; body: object };

const skeinOption = (id: string, yarn: Yarn, note: string, skeins: Skein[]): Option => ({
  id,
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
  label: `${name}: ${note}`,
  have: cans.reduce((sum, c) => sum + c.left_g, 0),
  body: { can_ids: cans.map((c) => c.id) },
});

/** Начатую банку выбирают отдельно, новые одного веса списываются вместе. */
function glueOptions(s: State): Option[] {
  return inStock(s, "glue").flatMap((m) => {
    const cans = s.glue_cans.filter((c) => c.material_id === m.id);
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
      : inStock(s, kind).map((m) => ({ id: m.id, label: m.name, have: m.qty, body: { material_id: m.id } }));

type Props = { target?: { kind: Kind; id?: string }; onClose: () => void };
/** Окно ручного списания. Вместо отдельного подтверждения само показывает, сколько спишется и что останется. */
export function WriteOffSheet({ target, onClose }: Props) {
  const { s, act } = useApp();
  const [kind, setKind] = useState<Kind>(() => target?.kind ?? kinds.find((k) => optionsOf(s, k).length) ?? "canvas"),
    [picked, setPicked] = useState(target?.id ?? "");
  const [bySize, setBySize] = useState(false),
    [amount, setAmount] = useState(""),
    [length, setLength] = useState(""),
    [width, setWidth] = useState("");
  const options = optionsOf(s, kind),
    item = options.find((o) => o.id === picked) ?? options[0];
  const cloth = isCloth(kind),
    q = cloth && bySize ? num(length) * num(width) : num(amount, UNIT[kind]);
  const clear = () => {
    setAmount("");
    setLength("");
    setWidth("");
  };
  const save = async (f: Record<string, string>) => {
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
          setKind(e.target.value as Kind);
          setPicked("");
          clear();
        }}
      >
        <KindOptions kinds={kinds} />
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
          {cloth && (
            <Choice
              label={t("off.how")}
              value={bySize}
              onChange={(v) => {
                setBySize(v);
                clear();
              }}
              items={[
                [false, t("off.byArea"), Grid2x2],
                [true, t("off.bySize"), Ruler],
              ]}
            />
          )}
          {cloth && bySize ? (
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={t("f.length")}
                icon={MoveVertical}
                inputMode="numeric"
                value={length}
                onChange={(e) => setLength(e.target.value)}
              />
              <Field
                label={t("f.width")}
                icon={MoveHorizontal}
                inputMode="numeric"
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </div>
          ) : (
            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">
                <Field
                  label={t("off.qty", { u: isWeighed(kind) ? t("off.g") : t(`u.${kind}`) })}
                  icon={Hash}
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <Button className="min-h-12 whitespace-nowrap" onClick={() => setAmount(decimal(item.have / UNIT[kind]))}>
                {t("off.everything", { q: usedQty(kind, item.have) })}
              </Button>
            </div>
          )}
          <Result kind={kind} q={q} have={item.have} />
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
            <Select label={t("off.reason")} name="reason" icon={CircleHelp}>
              {WRITEOFF_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`off.reason.${r}`)}
                </option>
              ))}
            </Select>
            <Field label={t("f.date")} name="date" type="date" max={today()} defaultValue={today()} />
          </div>
          <Field
            label={t("sale.comment")}
            name="comment"
            required={false}
            maxLength={MAX_LENGTH.comment}
            placeholder={t("sale.optional")}
          />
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
