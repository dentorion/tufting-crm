import { Calculator, Coins, Plus, Scale, Spool, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { isEntered, UNIT, USAGE_KINDS, type UsageKind, GROSZ_PER_ZLOTY } from "../../../shared/domain";
import { costOfRug, takenFor } from "../../../shared/costs";
import { fullSum } from "../../../shared/norms";
import { sumOf } from "../../../shared/sum";
import type { Yarn } from "../../../shared/types";
import { priceLine, type UsageLine } from "../../../shared/usage";
import { sameModel } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, decimalZl, exact, grosz, num, today, zl, WHOLE } from "../../lib/format";
import { ownUsage } from "../../lib/usage";
import {
  Button,
  Choice,
  Confirm,
  Field,
  IconButton,
  KindIcon,
  Muted,
  NotCounted,
  Note,
  Sheet,
  YarnSelect,
} from "../../ui";
import { NoPrice } from "./RugCost";
import type { RugSheetProps } from "./RugSheets";

type Way = "lines" | "memory";
type WeightUnit = "g" | "skein";
type YarnRow = { key: number; yarn: Yarn; text: string };

const toGrams = (row: YarnRow, unit: WeightUnit) => num(row.text, unit === "skein" ? row.yarn.skein_g : 1);
const toText = (grams: number, yarn: Yarn, unit: WeightUnit) =>
  decimal(unit === "skein" ? Number((grams / yarn.skein_g).toFixed(2)) : grams);
/** Расход в мотках вводят долями до тысячных. */
const SKEIN_PARTS = 1000;
const materialQty = (kind: UsageKind, text: string) => (kind === "stick" ? exact : num)(text, UNIT[kind]);

/** Что ушло на ковёр: по пряже и материалам или одной суммой. Склад от этого не меняется. */
export function UsageSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const [saved] = useState(() => ownUsage(s, rug).lines);
  const [way, setWay] = useState<Way>(rug.own_cost === null ? "lines" : "memory"),
    [unit, setUnit] = useState<WeightUnit>("g"),
    [sum, setSum] = useState(rug.own_cost === null ? "" : decimalZl(rug.own_cost)),
    [isRemoving, setRemoving] = useState(false);
  const [rows, setRows] = useState<YarnRow[]>(() => {
    const own = saved.flatMap((x, key) => (x.yarn ? { key, yarn: x.yarn, text: decimal(x.qty) } : []));
    // Подряд обычно вносят похожие ковры: начинаем с модели, которую указали последней.
    const last = s.yarns.find((y) => y.id === s.rug_usage.at(-1)?.yarn_id) ?? s.yarns[0];
    return saved.length || !last ? own : [{ key: 0, yarn: last, text: "" }];
  });
  const [materials, setMaterials] = useState(
    () =>
      Object.fromEntries(
        USAGE_KINDS.map((kind) => {
          const qty = saved.find((x) => x.kind === kind)?.qty;
          return [kind, qty === undefined ? "" : decimal(qty / UNIT[kind])];
        }),
      ) as Record<UsageKind, string>,
  );
  const free = s.yarns.filter((y) => !rows.some((r) => r.yarn.id === y.id));
  const addRow = () => {
    const last = rows.at(-1)?.yarn,
      yarn = free.find((y) => last && sameModel(y, last)) ?? free[0];
    setRows([...rows, { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, yarn, text: "" }]);
  };
  const changeRow = (key: number, patch: Partial<YarnRow>) =>
    setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const changeUnit = (next: WeightUnit) => {
    setRows(
      rows.map((r) => {
        const grams = toGrams(r, unit);
        return Number.isNaN(grams) ? r : { ...r, text: toText(grams, r.yarn, next) };
      }),
    );
    setUnit(next);
  };

  // Те же правила, что при сохранении: неизменённая строка держит прежнюю стоимость.
  const costOf = (line: UsageLine) => (line.qty > 0 ? priceLine(s, saved, line, today()).cost : 0);
  const yarnCosts = rows.map((r) => costOf({ yarn_id: r.yarn.id, kind: null, qty: toGrams(r, unit) }));
  const filled = USAGE_KINDS.filter((kind) => materials[kind].trim()),
    materialCost = (kind: UsageKind) => costOf({ yarn_id: null, kind, qty: materialQty(kind, materials[kind]) });
  const framed = costOfRug(s, rug),
    // Списанное со склада уже в себестоимости: второй раз его не указывают.
    taken = framed?.lines ?? takenFor(s, rug),
    total = fullSum([...yarnCosts, ...filled.map(materialCost)]);
  const hasLines = rows.some((r) => r.text.trim()) || filled.length > 0;

  if (isRemoving)
    return (
      <Confirm
        title={t("usage.removeTitle", { name: rug.name })}
        onClose={onClose}
        onConfirm={() => act("usage.remove", { rug_id: rug.id })}
      >
        <Note>{t("usage.removeHint")}</Note>
      </Confirm>
    );
  return (
    <Sheet
      icon={Calculator}
      title={t("usage.title", { name: rug.name })}
      onClose={onClose}
      onSubmit={() =>
        act("usage.save", {
          rug_id: rug.id,
          ...(way === "memory"
            ? { own_cost: grosz(sum) }
            : {
                date: today(),
                yarns: rows.length ? rows.map((r) => ({ yarn_id: r.yarn.id, grams: toGrams(r, unit) })) : undefined,
                ...Object.fromEntries(filled.map((kind) => [kind, materialQty(kind, materials[kind])])),
              }),
        })
      }
    >
      <Note>{t("usage.hint")}</Note>
      <Choice
        label={t("usage.way")}
        value={way}
        onChange={setWay}
        items={[
          ["lines", t("usage.byLines"), Spool],
          ["memory", t("usage.byMemory"), Coins],
        ]}
      />
      {way === "memory" ? (
        <>
          {hasLines && <Note danger>{t("usage.losesLines")}</Note>}
          <Field
            label={t("usage.sum")}
            name="total"
            scale={GROSZ_PER_ZLOTY}
            value={sum}
            onChange={(e) => setSum(e.target.value)}
          />
        </>
      ) : (
        <>
          {sum.trim() && <Note danger>{t("usage.losesSum")}</Note>}
          <Choice
            label={t("usage.unit")}
            value={unit}
            onChange={changeUnit}
            items={[
              ["g", t("usage.inGrams"), Scale],
              ["skein", t("usage.inSkeins"), Spool],
            ]}
          />
          {rows.map((r, i) => (
            <div key={r.key} className="space-y-3 rounded-2xl border-flow p-3">
              <YarnSelect
                yarns={[r.yarn, ...free]}
                value={r.yarn.id}
                onPick={(id) => changeRow(r.key, { yarn: s.yarns.find((y) => y.id === id)! })}
              />
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <Field
                    label={t(unit === "g" ? "usage.grams" : "usage.skeins", { g: r.yarn.skein_g })}
                    name="w"
                    scale={unit === "g" ? WHOLE : SKEIN_PARTS}
                    value={r.text}
                    onChange={(e) => changeRow(r.key, { text: e.target.value })}
                  />
                </div>
                <Cost value={yarnCosts[i]} />
                <IconButton
                  danger
                  icon={Trash2}
                  label={t("usage.removeRow")}
                  onClick={() => setRows(rows.filter((x) => x !== r))}
                />
              </div>
            </div>
          ))}
          {free.length > 0 && (
            <Button className="w-full" icon={Plus} onClick={addRow}>
              {t("usage.addRow")}
            </Button>
          )}
          {isEntered(rug) &&
            USAGE_KINDS.filter((kind) => !taken.some((x) => x.kind === kind)).map((kind) => (
              <div key={kind} className="flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <Field
                    label={`${t(`kind.${kind}`)}, ${t(`norms.unit.${kind}`)}`}
                    name={kind}
                    icon={<KindIcon kind={kind} />}
                    scale={UNIT[kind]}
                    required={false}
                    placeholder={t("sale.ifAny")}
                    value={materials[kind]}
                    onChange={(e) => setMaterials({ ...materials, [kind]: e.target.value })}
                  />
                </div>
                {materials[kind].trim() && <Cost value={materialCost(kind)} />}
              </div>
            ))}
          <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
            <span className="font-medium">{t(framed ? "cost.title" : "usage.cost")}</span>
            <span className="text-xl font-bold">
              {total === null ? <NotCounted /> : zl(sumOf(taken, (x) => x.cost) + total)}
            </span>
          </div>
        </>
      )}
      {(saved.length > 0 || rug.own_cost !== null) && (
        <Button className="w-full" icon={Trash2} onClick={() => setRemoving(true)}>
          {t("usage.remove")}
        </Button>
      )}
    </Sheet>
  );
}

const Cost = ({ value }: { value: number | null }): ReactNode => (
  <div className="flex min-h-12 shrink-0 items-center font-semibold">
    {value === null ? (
      <Muted>
        <NoPrice />
      </Muted>
    ) : (
      zl(value)
    )}
  </div>
);
