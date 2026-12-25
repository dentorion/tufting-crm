import { BellPlus, Hash, Package, Palette, Pencil, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useState } from "react";
import { type Kind, UNIT } from "../../../shared/domain";
import type { Minimum, State } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, num, optNum, qty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { materialUnits, type PlanLine, planLine, shelfSkeins, STOCK_KINDS } from "../../lib/stock";
import {
  Button,
  Card,
  Confirm,
  Field,
  IconButton,
  IconTile,
  KindOptions,
  Muted,
  Note,
  ProductName,
  Row,
  Select,
  Sheet,
  Title,
} from "../../ui";

/** Вкладка «План закупки»: что пора заказать и все заданные минимумы. */
export function Plan() {
  const { s, act } = useApp();
  // "new" или номер правила, которое правят.
  const [open, setOpen] = useState<string | null>(null),
    [removing, setRemoving] = useState<PlanLine | null>(null);
  const lines = s.minimums.map((m) => planLine(s, m)),
    low = lines.filter((l) => l.low),
    enough = lines.filter((l) => !l.low);
  const editing = s.minimums.find((m) => m.id === open);
  const row = (l: PlanLine) => (
    <PlanRow key={l.rule.id} line={l} onEdit={() => setOpen(l.rule.id)} onRemove={() => setRemoving(l)} />
  );
  return (
    <div className="space-y-4">
      <Button primary icon={Plus} className="w-full md:w-auto" onClick={() => setOpen("new")}>
        {t("plan.add")}
      </Button>
      <Card>
        <Title icon={ShoppingCart} tone={low.length ? "accent" : undefined}>
          {t("plan.low")}
        </Title>
        {low.map(row)}
        {!low.length && (
          <div className="mt-2">
            <Muted>{lines.length ? t("plan.lowNone") : `${t("plan.none")}. ${t("plan.hint")}`}</Muted>
          </div>
        )}
      </Card>
      {enough.length > 0 && (
        <Card>
          <Title icon={Package}>{t("plan.ok")}</Title>
          {enough.map(row)}
        </Card>
      )}
      {open === "new" && <AddSheet onClose={() => setOpen(null)} />}
      {editing && <EditSheet rule={editing} onClose={() => setOpen(null)} />}
      {removing && (
        <Confirm
          title={t("plan.removeTitle", { name: removing.name })}
          onClose={() => setRemoving(null)}
          onConfirm={() => act("plan.remove", { rule_id: removing.rule.id })}
        >
          <Note>{t("plan.removeHint")}</Note>
        </Confirm>
      )}
    </div>
  );
}

function PlanRow({ line: l, onEdit, onRemove }: { line: PlanLine; onEdit: () => void; onRemove: () => void }) {
  return (
    <Row>
      <IconTile icon={kindIcon[l.kind]} tone={l.low ? "accent" : undefined} />
      <div className="min-w-0 flex-1">
        <ProductName name={l.name} yarn={l.yarn} />
        <Muted>{t("plan.stock", { have: qty(l.kind, l.have), min: qty(l.kind, l.rule.min_qty) })}</Muted>
      </div>
      {l.low && (
        <div className="whitespace-nowrap text-right">
          <div className="text-xs text-muted">{t("plan.toOrder")}</div>
          <div className="text-lg font-bold text-accent">{qty(l.kind, l.order)}</div>
        </div>
      )}
      <span className="flex shrink-0">
        <IconButton icon={Pencil} label={t("plan.edit", { name: l.name })} onClick={onEdit} />
        <IconButton danger icon={Trash2} label={t("plan.remove", { name: l.name })} onClick={onRemove} />
      </span>
    </Row>
  );
}

const amounts = (f: Record<string, string>, kind: Kind) => ({
  min_qty: num(f.min, UNIT[kind]),
  order_qty: optNum(f.order, UNIT[kind]),
});

/** Минимум и сколько заказывать. rule: уже сохранённые значения. */
function AmountFields({ kind, have, rule }: { kind: Kind; have: number; rule?: Minimum }) {
  const u = t(`u.${kind}`);
  return (
    <>
      <Muted>{t("plan.now", { q: qty(kind, have) })}</Muted>
      <Field
        key={`min ${kind}`}
        label={t("plan.min", { u })}
        name="min"
        icon={Hash}
        inputMode="decimal"
        defaultValue={rule ? decimal(rule.min_qty / UNIT[kind]) : ""}
      />
      <Field
        key={`order ${kind}`}
        label={t("plan.order", { u })}
        name="order"
        icon={ShoppingCart}
        inputMode="decimal"
        required={false}
        placeholder={t("sale.optional")}
        defaultValue={rule?.order_qty ? decimal(rule.order_qty / UNIT[kind]) : ""}
      />
      <Note>{t("plan.orderAuto")}</Note>
    </>
  );
}

function EditSheet({ rule, onClose }: { rule: Minimum; onClose: () => void }) {
  const { s, act } = useApp();
  const { kind, name, have } = planLine(s, rule);
  return (
    <Sheet
      icon={Pencil}
      title={name}
      onClose={onClose}
      onSubmit={(f) => act("plan.edit", { rule_id: rule.id, ...amounts(f, kind) })}
    >
      <AmountFields kind={kind} have={have} rule={rule} />
    </Sheet>
  );
}

/** Товары вида, для которых минимума ещё нет. */
function withoutRule(s: State, kind: Kind) {
  if (kind === "yarn")
    return s.yarns
      .filter((y) => !s.minimums.some((m) => m.yarn_id === y.id))
      .map((y) => ({ id: y.id, name: yarnName(y), have: shelfSkeins(s, y.id).length }));
  return s.materials
    .filter((m) => m.kind === kind && !s.minimums.some((x) => x.material_id === m.id))
    .map((m) => ({ id: m.id, name: m.name, have: materialUnits(s, m) }));
}

function AddSheet({ onClose }: { onClose: () => void }) {
  const { s, act } = useApp();
  const [kind, setKind] = useState<Kind>(() => STOCK_KINDS.find((k) => withoutRule(s, k).length) ?? "yarn"),
    [picked, setPicked] = useState("");
  const options = withoutRule(s, kind),
    item = options.find((o) => o.id === picked) ?? options[0],
    isYarn = kind === "yarn";
  const save = (f: Record<string, string>) =>
    act("plan.add", { [isYarn ? "yarn_id" : "material_id"]: item.id, ...amounts(f, kind) });
  return (
    <Sheet icon={BellPlus} title={t("plan.add")} onClose={onClose} onSubmit={item ? save : undefined}>
      <Select
        label={t("f.material")}
        icon={kindIcon[kind]}
        value={kind}
        onChange={(e) => {
          setKind(e.target.value as Kind);
          setPicked("");
        }}
      >
        <KindOptions kinds={STOCK_KINDS} />
      </Select>
      {item ? (
        <>
          <Select
            label={t(isYarn ? "yarn.which" : "f.name")}
            icon={isYarn ? Palette : Package}
            value={item.id}
            onChange={(e) => setPicked(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
          <AmountFields kind={kind} have={item.have} />
        </>
      ) : (
        <Note>{t("plan.nothing")}</Note>
      )}
    </Sheet>
  );
}
