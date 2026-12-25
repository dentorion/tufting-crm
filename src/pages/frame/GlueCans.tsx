import { PaintBucket, Plus, Scale, Trash2 } from "lucide-react";
import { useState } from "react";
import { isNewCan, weigh } from "../../../shared/glue";
import type { GlueCan, State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { grams, num, weight } from "../../lib/format";
import { Button, Field, IconButton, Muted, Note, Select } from "../../ui";

/** Одна банка в проклейке. Вес вводят вместе с банкой. */
type Used = { canId: string; before: string; after: string; finished: boolean };

/** Вес начатой банки известен с прошлого раза, новую нужно взвесить. */
const start = (can: GlueCan): Used => ({
  canId: can.id,
  before: can.tare_g === null ? "" : String(can.left_g + can.tare_g),
  after: "",
  finished: false,
});

const canName = (s: State, c: GlueCan) => {
  const { name } = s.materials.find((m) => m.id === c.material_id)!;
  return isNewCan(c) ? t("glue.new", { name, w: weight(c.full_g) }) : t("glue.open", { name, w: grams(c.left_g) });
};

/** Чем клеили или отказ записывать вес. params: то же самое для сервера, ready: есть что отправить. */
export function useGlue() {
  const { s } = useApp();
  const [picked, setUsed] = useState<Used[]>([]),
    [noWeight, setNoWeight] = useState(false);
  // Пока окно открыто, выбранную банку мог израсходовать другой человек.
  const left = picked.filter((u) => s.glue_cans.some((c) => c.id === u.canId));
  // Начатые банки сервер отдаёт первыми: их и предлагаем.
  const used = left.length ? left : s.glue_cans.slice(0, 1).map(start);
  const params = () =>
    noWeight
      ? { no_weight: true }
      : {
          cans: used.map((u) => ({
            can_id: u.canId,
            before_g: num(u.before),
            after_g: num(u.after),
            finished: u.finished,
          })),
        };
  return { used, setUsed, noWeight, setNoWeight, params, ready: noWeight || used.length > 0 };
}
type Glue = ReturnType<typeof useGlue>;

/** Вес клея или галочка «не записывать». Без skipHint отказаться нельзя: окно открыли ради веса. */
export function GlueCans({ glue, skipHint }: { glue: Glue; skipHint?: string }) {
  const { noWeight, setNoWeight } = glue;
  return (
    <>
      {skipHint && (
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-accent"
            checked={noWeight}
            onChange={(e) => setNoWeight(e.target.checked)}
          />
          {t("frame.noWeight")}
        </label>
      )}
      {noWeight ? <Muted>{skipHint}</Muted> : <Cans {...glue} />}
    </>
  );
}

/** Сколько клея ушло, видно по весу банки до и после. */
function Cans({ used, setUsed }: Pick<Glue, "used" | "setUsed">) {
  const { s } = useApp();
  const free = s.glue_cans.filter((c) => !used.some((u) => u.canId === c.id));
  const change = (i: number, patch: Partial<Used>) => setUsed(used.map((u, n) => (n === i ? { ...u, ...patch } : u)));
  if (!used.length) return <Muted>{t("frame.noGlue")}</Muted>;
  return (
    <>
      {used.map((u, i) => {
        const can = s.glue_cans.find((c) => c.id === u.canId)!;
        return (
          <CanFields
            key={u.canId}
            can={can}
            choices={oneOfEach([can, ...free])}
            value={u}
            onPick={(c) => change(i, start(c))}
            onChange={(patch) => change(i, patch)}
            onRemove={used.length > 1 ? () => setUsed(used.filter((x) => x !== u)) : undefined}
          />
        );
      })}
      {free.length > 0 && (
        <Button icon={Plus} className="w-full" onClick={() => setUsed([...used, start(free[0])])}>
          {t("glue.add")}
        </Button>
      )}
    </>
  );
}

/** Одинаковые новые банки в списке показываем одной строкой: какую из них открыть, неважно. */
const oneOfEach = (cans: GlueCan[]) =>
  cans.filter(
    (c, i) =>
      c.tare_g !== null ||
      cans.findIndex(
        (x) => x.tare_g === null && x.material_id === c.material_id && x.full_g === c.full_g && x.left_g === c.left_g,
      ) === i,
  );

type CanFieldsProps = {
  can: GlueCan;
  choices: GlueCan[];
  value: Used;
  onPick: (can: GlueCan) => void;
  onChange: (patch: Partial<Used>) => void;
  onRemove?: () => void;
};
function CanFields({ can, choices, value, onPick, onChange, onRemove }: CanFieldsProps) {
  const { s } = useApp();
  return (
    <div role="group" className="space-y-3 rounded-xl border border-line bg-surface p-3.5">
      <div className="flex items-end gap-1">
        <div className="min-w-0 flex-1">
          <Select
            label={t("glue.can")}
            icon={PaintBucket}
            value={can.id}
            onChange={(e) => onPick(choices.find((c) => c.id === e.target.value)!)}
          >
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {canName(s, c)}
              </option>
            ))}
          </Select>
        </div>
        {onRemove && <IconButton danger icon={Trash2} label={t("glue.removeCan")} onClick={onRemove} />}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("glue.before")}
          icon={Scale}
          inputMode="numeric"
          value={value.before}
          onChange={(e) => onChange({ before: e.target.value })}
        />
        {!value.finished && (
          <Field
            label={t("glue.after")}
            icon={Scale}
            inputMode="numeric"
            value={value.after}
            onChange={(e) => onChange({ after: e.target.value })}
          />
        )}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={value.finished}
          onChange={(e) => onChange({ finished: e.target.checked })}
        />
        {t("glue.finished")}
      </label>
      <Weighing can={can} value={value} />
    </div>
  );
}

/** Что получается из введённого веса: расход, остаток и расхождение с прошлым взвешиванием. */
function Weighing({ can, value }: { can: GlueCan; value: Used }) {
  const before = num(value.before),
    after = value.finished ? null : num(value.after);
  const isNew = can.tare_g === null;
  if (!(before > 0) || !(after === null || after > 0)) return isNew ? <Muted>{t("glue.newHint")}</Muted> : null;
  const r = weigh(can, before, after);
  if (r.error) return <Note danger>{t(`err.${r.error}`)}</Note>;
  return (
    <Note>
      {t("glue.result", { used: grams(r.used!), left: grams(r.left!) })}
      {isNew && <Muted>{t("glue.tare", { g: grams(r.tare!) })}</Muted>}
      {r.fix !== 0 && <Muted>{t("glue.fix", { g: `${r.fix! > 0 ? "+" : "−"}${grams(Math.abs(r.fix!))}` })}</Muted>}
    </Note>
  );
}
