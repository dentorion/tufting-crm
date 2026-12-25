import { GRAMS_PER_KG, isCloth, type Kind, MAX_LENGTH, UNIT } from "../../../shared/domain";
import type { Material, PurchaseItem, Yarn } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { decimal, decimalZl, grosz, num } from "../../lib/format";
import { Field, Note, Select } from "../../ui";
import { BrandFields } from "./BrandFields";

/** Обычный моток: подставляем в новую пряжу, чтобы реже вводить. */
const DEFAULT_SKEIN = { g: 100, m: 100, hex: "#d8c3a5" };

const quantityLabel: Record<Exclude<Kind, "canvas" | "backing">, Key> = {
  yarn: "yarn.count",
  glue: "f.cans",
  spray: "f.cans",
  stick: "f.pieces",
  tool: "f.pieces",
};

/** Переводит поля товара в то, что ждёт сервер. Каких полей не было на экране, тех нет и в f. */
export function readItemFields(f: Record<string, string>, kind: Kind) {
  const cloth = isCloth(kind);
  const qty =
    f.area !== undefined ? num(f.area, UNIT[kind]) : cloth ? num(f.width) * num(f.length) : num(f.qty, UNIT[kind]);
  const about =
    kind === "yarn"
      ? {
          brand: f.brand,
          model: f.model,
          color: f.color,
          hex: f.hex,
          skein_g: num(f.skein_g ?? ""),
          skein_m: num(f.skein_m ?? ""),
        }
      : { name: f.name };
  const can_g = kind === "glue" ? num(f.can, f.can_unit === "kg" ? GRAMS_PER_KG : 1) : undefined;
  return { ...about, qty, can_g, total: grosz(f.total) };
}

type Props = {
  kind: Kind;
  /** Товара ещё нет в списках: спрашиваем описание. */
  isNew: boolean;
  /** Товар, описание которого правят вместе со строкой закупки. */
  yarn?: Yarn;
  material?: Material;
  /** Строка закупки, которую правят: её количество и сумма. */
  old: PurchaseItem | null;
};
export function ItemFields({ kind, isNew, yarn, material, old }: Props) {
  const isYarn = kind === "yarn";
  return (
    <div className="space-y-4">
      {isYarn && (isNew || yarn) && <YarnFields yarn={yarn} />}
      {!isYarn && (isNew || material) && (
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

function YarnFields({ yarn }: { yarn?: Yarn }) {
  return (
    <>
      <BrandFields yarn={yarn} />
      <div className="grid grid-cols-[1fr_6.5rem] items-end gap-3">
        <Field label={t("yarn.color")} name="color" maxLength={MAX_LENGTH.name} defaultValue={yarn?.color} />
        <Field label={t("yarn.hex")} name="hex" type="color" defaultValue={yarn?.hex ?? DEFAULT_SKEIN.hex} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("yarn.skeinG")}
          name="skein_g"
          inputMode="numeric"
          defaultValue={yarn?.skein_g ?? DEFAULT_SKEIN.g}
        />
        <Field
          label={t("yarn.skeinM")}
          name="skein_m"
          inputMode="numeric"
          defaultValue={yarn?.skein_m ?? DEFAULT_SKEIN.m}
        />
      </div>
      {yarn && <Note>{t("buy.yarnHint")}</Note>}
    </>
  );
}

/** Количество и сумма. Ткань покупают размером, а правят уже площадью: размеров в базе нет. */
function AmountFields({ kind, old }: { kind: Kind; old: PurchaseItem | null }) {
  const total = (
    <Field
      label={t("f.total")}
      name="total"
      inputMode="decimal"
      defaultValue={old ? decimalZl(old.total) : undefined}
    />
  );
  if (kind === "canvas" || kind === "backing") {
    if (!old)
      return (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("f.width")} name="width" inputMode="numeric" />
            <Field label={t("f.length")} name="length" inputMode="numeric" />
          </div>
          {total}
        </>
      );
    return (
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.area")} name="area" inputMode="decimal" defaultValue={decimal(old.qty / UNIT[kind])} />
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
        inputMode="decimal"
        defaultValue={old ? decimal(old.qty / UNIT[kind]) : undefined}
      />
      {total}
    </div>
  );
}

/** Вес клея, указанный на банке. Пластик сюда не входит. */
const CanWeight = ({ can_g }: { can_g?: number | null }) => (
  <>
    <Field
      label={t("f.canWeight")}
      name="can"
      inputMode="decimal"
      defaultValue={can_g ? decimal(can_g / GRAMS_PER_KG) : undefined}
    />
    <Select label={t("f.unit")} name="can_unit" defaultValue="kg">
      <option value="kg">{t("u.kg")}</option>
      <option value="g">{t("u.g")}</option>
    </Select>
  </>
);
