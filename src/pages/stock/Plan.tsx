import { BellPlus, Hash, Package, Pencil, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useState } from "react";
import { type Kind, PLAN_SCRAP_G, RUG_KINDS, UNIT } from "../../../shared/domain";
import type { Minimum, State } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, exact, optExact, qty } from "../../lib/format";
import { knownYarns, materialUnits, type PlanLine, planLine, planSkeins } from "../../lib/stock";
import {
  Button,
  Card,
  Confirm,
  Field,
  IconButton,
  KindIcon,
  KindOptions,
  KindTile,
  Muted,
  Note,
  Options,
  ProductName,
  Row,
  Select,
  Sheet,
  Title,
  YarnSelect,
} from "../../ui";
import { BuySheet } from "../buy/BuySheet";

/** Вкладка «План закупки»: что пора заказать и все заданные минимумы. */
export function Plan() {
  const { s, act } = useApp();
  // "new" или номер правила, которое правят.
  const [open, setOpen] = useState<string | null>(null),
    [removing, setRemoving] = useState<PlanLine | null>(null),
    [buying, setBuying] = useState<PlanLine | null>(null);
  const lines = s.minimums.map((m) => planLine(s, m)),
    low = lines.filter((l) => l.low),
    enough = lines.filter((l) => !l.low);
  const editing = s.minimums.find((m) => m.id === open);
  const row = (l: PlanLine) => (
    <PlanRow
      key={l.rule.id}
      line={l}
      onBuy={() => setBuying(l)}
      onEdit={() => setOpen(l.rule.id)}
      onRemove={() => setRemoving(l)}
    />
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
      {buying && (
        <BuySheet
          purchase={null}
          firstKind={buying.kind}
          firstId={buying.rule.yarn_id ?? buying.rule.material_id ?? undefined}
          onClose={() => setBuying(null)}
        />
      )}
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

/** «4 шт., ещё начатых до 50 г: 1»: иначе непонятно, почему на складе мотков больше. */
const stockText = (kind: Kind, have: number, scraps: number) =>
  [qty(kind, have), scraps > 0 && t("plan.scraps", { n: scraps, g: PLAN_SCRAP_G })].filter(Boolean).join(", ");

type PlanRowProps = { line: PlanLine; onBuy: () => void; onEdit: () => void; onRemove: () => void };
function PlanRow({ line: l, onBuy, onEdit, onRemove }: PlanRowProps) {
  return (
    <Row>
      <KindTile kind={l.kind} />
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
        <div className="min-w-0 flex-1">
          <ProductName name={l.name} yarn={l.yarn} />
          <Muted>
            {t("plan.stock", { have: stockText(l.kind, l.have, l.scraps), min: qty(l.kind, l.rule.min_qty) })}
          </Muted>
        </div>
        {l.low && (
          <div className="flex items-baseline gap-2 whitespace-nowrap sm:block sm:text-right">
            <div className="text-xs text-muted">{t("plan.toOrder")}</div>
            <div className="text-lg font-bold text-accent">{qty(l.kind, l.order)}</div>
          </div>
        )}
      </div>
      <span className="flex shrink-0">
        {l.low && <IconButton icon={ShoppingCart} label={t("stock.buyItem", { name: l.name })} onClick={onBuy} />}
        <IconButton icon={Pencil} label={t("plan.edit", { name: l.name })} onClick={onEdit} />
        <IconButton danger icon={Trash2} label={t("plan.remove", { name: l.name })} onClick={onRemove} />
      </span>
    </Row>
  );
}

const amounts = (f: Record<string, string>, kind: Kind) => ({
  min_qty: exact(f.min, UNIT[kind]),
  order_qty: optExact(f.order, UNIT[kind]),
});

/** Минимум и сколько заказывать. rule: уже сохранённые значения. */
type AmountFieldsProps = { kind: Kind; have: number; scraps: number; rule?: Minimum };
function AmountFields({ kind, have, scraps, rule }: AmountFieldsProps) {
  const u = t(`u.${kind}`);
  return (
    <>
      <Muted>{t("plan.now", { q: stockText(kind, have, scraps) })}</Muted>
      <Field
        key={`min ${kind}`}
        label={t("plan.min", { u })}
        name="min"
        icon={Hash}
        scale={UNIT[kind]}
        defaultValue={rule ? decimal(rule.min_qty / UNIT[kind]) : ""}
      />
      <Field
        key={`order ${kind}`}
        label={t("plan.order", { u })}
        name="order"
        icon={ShoppingCart}
        scale={UNIT[kind]}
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
  const { kind, name, have, scraps } = planLine(s, rule);
  return (
    <Sheet
      icon={Pencil}
      title={name}
      onClose={onClose}
      onSubmit={(f) => act("plan.edit", { rule_id: rule.id, ...amounts(f, kind) })}
    >
      <AmountFields kind={kind} have={have} scraps={scraps} rule={rule} />
    </Sheet>
  );
}

/** Товары вида, для которых минимума ещё нет. */
function withoutRule(s: State, kind: Kind) {
  if (kind === "yarn")
    return knownYarns(s)
      .filter((y) => !s.minimums.some((m) => m.yarn_id === y.id))
      .map((y) => ({ id: y.id, name: yarnName(y), ...planSkeins(s, y.id) }));
  return s.materials
    .filter((m) => m.kind === kind && !s.minimums.some((x) => x.material_id === m.id))
    .map((m) => ({ id: m.id, name: m.name, have: materialUnits(s, m), scraps: 0 }));
}

/** yarnId: какую пряжу предложить сразу. */
export function AddSheet({ yarnId, onClose }: { yarnId?: string; onClose: () => void }) {
  const { s, act } = useApp();
  const [kind, setKind] = useState<Kind>(() =>
      yarnId ? "yarn" : (RUG_KINDS.find((k) => withoutRule(s, k).length) ?? "yarn"),
    ),
    // Список мог пополнить другой человек. Предложенный материал от этого меняться не должен.
    [picked, setPicked] = useState(() => yarnId ?? withoutRule(s, kind)[0]?.id);
  const options = withoutRule(s, kind),
    item = options.find((o) => o.id === picked) ?? options[0],
    isYarn = kind === "yarn";
  const save = (f: Record<string, string>) =>
    act("plan.add", { [isYarn ? "yarn_id" : "material_id"]: item.id, ...amounts(f, kind) });
  return (
    <Sheet icon={BellPlus} title={t("plan.add")} onClose={onClose} onSubmit={item ? save : undefined}>
      <Select
        label={t("f.material")}
        icon={<KindIcon kind={kind} />}
        value={kind}
        onChange={(e) => {
          const next = e.target.value as Kind;
          setKind(next);
          setPicked(withoutRule(s, next)[0]?.id);
        }}
      >
        <KindOptions kinds={RUG_KINDS} />
      </Select>
      {item ? (
        <>
          {isYarn ? (
            <YarnSelect
              yarns={s.yarns.filter((y) => options.some((o) => o.id === y.id))}
              value={item.id}
              onPick={setPicked}
            />
          ) : (
            <Select label={t("f.name")} icon={Package} value={item.id} onChange={(e) => setPicked(e.target.value)}>
              <Options items={options} />
            </Select>
          )}
          <AmountFields kind={kind} have={item.have} scraps={item.scraps} />
        </>
      ) : (
        <Note>{t("plan.nothing")}</Note>
      )}
    </Sheet>
  );
}
