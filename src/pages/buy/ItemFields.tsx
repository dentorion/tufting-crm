import { useState } from "react";
import {
  type Bought,
  GRAMS_PER_KG,
  isCloth,
  type Kind,
  MAX_LENGTH,
  UNIT,
  GROSZ_PER_ZLOTY,
} from "../../../shared/domain";
import type { PurchaseItem, Material, Yarn } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { decimal, decimalZl, exact, grosz, num, WHOLE } from "../../lib/format";
import { Field, Select } from "../../ui";
import { YarnFields } from "./YarnFields";

const quantityLabel: Record<Exclude<Kind, "canvas" | "backing">, Key> = {
  yarn: "yarn.count",
  glue: "f.cans",
  spray: "f.cans",
  stick: "f.pieces",
  tool: "f.pieces",
};

/** Переводит поля товара в то, что ждёт сервер. Каких полей не было на экране, тех нет и в f. */
export function readItemFields(f: Record<string, string>, kind: Bought) {
  if (kind === "service") return { kind: "tool", service: true, total: grosz(f.total) };
  const cloth = isCloth(kind);
  const qty =
    f.area !== undefined ? exact(f.area, UNIT[kind]) : cloth ? num(f.width) * num(f.length) : exact(f.qty, UNIT[kind]);
  const about =
    kind === "yarn"
      ? {
          brand: f.brand,
          model: f.model,
          color: f.color,
          color_name: f.color_name,
          hex: f.hex,
          skein_g: num(f.skein_g ?? ""),
          skein_m: num(f.skein_m ?? ""),
        }
      : { name: f.name };
  const can_g = kind === "glue" ? num(f.can, f.can_unit === "kg" ? GRAMS_PER_KG : 1) : undefined;
  return { kind, ...about, qty, can_g, total: grosz(f.total) };
}

type Props = {
  kind: Bought;
  /** Товара ещё нет в списках: спрашиваем описание. */
  isNew: boolean;
  /** Товар, описание которого правят вместе со строкой закупки. */
  yarn?: Yarn;
  /** Пряжа, выбранная из списка: её описание известно, спрашиваем только вес мотка. */
  chosen?: Yarn;
  /** На какую пряжу похожа новая. */
  like?: Yarn;
  material?: Material;
  /** Строка закупки, которую правят: её количество и сумма. */
  old: PurchaseItem | null;
};
export function ItemFields({ kind, isNew, yarn, chosen, like, material, old }: Props) {
  const isYarn = kind === "yarn";
  return (
    <div className="space-y-4">
      {isYarn && (isNew || yarn) && <YarnFields yarn={yarn} like={like} skein_g={old?.skein_g} />}
      {isYarn && !isNew && !yarn && (
        <Field key={chosen?.id} label={t("yarn.skeinG")} name="skein_g" scale={WHOLE} defaultValue={chosen?.skein_g} />
      )}
      {!isYarn && kind !== "service" && (isNew || material) && (
        <Field
          label={t("f.name")}
          name="name"
          maxLength={MAX_LENGTH.name}
          defaultValue={material?.name ?? (kind === "tool" ? "" : t(`kind.${kind}`))}
        />
      )}
      <AmountFields kind={kind} old={old} />
    </div>
  );
}

/** Количество и сумма, у обслуживания только сумма. Ткань покупают размером, а правят уже площадью: размеров в базе нет. */
function AmountFields({ kind, old }: { kind: Bought; old: PurchaseItem | null }) {
  const total = (
    <Field
      label={t("f.total")}
      name="total"
      scale={GROSZ_PER_ZLOTY}
      defaultValue={old ? decimalZl(old.total) : undefined}
    />
  );
  if (kind === "service") return total;
  if (isCloth(kind)) {
    if (!old)
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("f.width")} name="width" scale={WHOLE} />
            <Field label={t("f.length")} name="length" scale={WHOLE} />
          </div>
          {total}
        </>
      );
    return (
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.area")} name="area" scale={UNIT[kind]} defaultValue={decimal(old.qty / UNIT[kind])} />
        {total}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {kind === "glue" && <CanWeight can_g={old?.can_g} />}
      <Field
        label={t(quantityLabel[kind])}
        name="qty"
        scale={UNIT[kind]}
        defaultValue={old ? decimal(old.qty / UNIT[kind]) : undefined}
      />
      {total}
    </div>
  );
}

/** Вес клея, указанный на банке. Пластик сюда не входит. */
function CanWeight({ can_g }: { can_g?: number | null }) {
  const [isKg, setKg] = useState(true);
  return (
    <>
      <Field
        label={t("f.canWeight")}
        name="can"
        scale={isKg ? GRAMS_PER_KG : WHOLE}
        defaultValue={can_g ? decimal(can_g / GRAMS_PER_KG) : undefined}
      />
      <Select
        label={t("f.unit")}
        name="can_unit"
        value={isKg ? "kg" : "g"}
        onChange={(e) => setKg(e.target.value === "kg")}
      >
        <option value="kg">{t("u.kg")}</option>
        <option value="g">{t("u.g")}</option>
      </Select>
    </>
  );
}
