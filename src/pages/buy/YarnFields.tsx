import { useState } from "react";
import { WHOLE } from "../../lib/format";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { sameName } from "../../../shared/names";
import { DEFAULT_HEX, sameYarn } from "../../../shared/yarn";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { Field, Note, Select } from "../../ui";

/** Обычный моток: подставляем в новую пряжу, чтобы реже вводить. */
const DEFAULT_SKEIN = { color_name: "", skein_g: 100, skein_m: 100, hex: DEFAULT_HEX };

type Props = {
  /** Пряжа, описание которой правят. Без неё вводят новую. */
  yarn?: Yarn;
  /** На какую пряжу похожа новая: подставляем её фирму и модель. */
  like?: Yarn;
  /** Вес мотков в закупке, которую правят. */
  skein_g?: number | null;
};
/** Описание пряжи. Фирма и модель из справочника, уже известный цвет узнаём по номеру. */
export function YarnFields({ yarn, like: similar, skein_g }: Props) {
  const { s } = useApp();
  // Новую пряжу чаще докупают той же фирмы, что и в прошлый раз.
  const like = yarn ?? similar ?? s.yarns.at(-1);
  const modelsOf = (brand: string) => {
    const known = s.brands.find((b) => sameName(b.name, brand));
    return s.models.filter((m) => m.brand_id === known?.id).map((m) => m.name);
  };
  const firstModel = (brand: string) => (like && sameName(like.brand, brand) ? like.model : (modelsOf(brand)[0] ?? ""));

  const [brand, setBrand] = useState(like?.brand ?? s.brands[0]?.name ?? ""),
    [model, setModel] = useState(() => firstModel(brand)),
    [color, setColor] = useState(yarn?.color ?? ""),
    [skein, setSkein] = useState({ ...DEFAULT_SKEIN, ...yarn, ...(skein_g && { skein_g }) });
  // При правке известную не ищем: это переименовало бы эту пряжу.
  const findKnown = (text: string) =>
    yarn ? undefined : s.yarns.find((y) => sameYarn(y, { brand, model, color: text }));
  const known = findKnown(color);

  const pickColor = (text: string) => {
    setColor(text);
    const found = findKnown(text);
    if (found) setSkein(found);
  };
  const pickBrand = (name: string) => {
    setBrand(name);
    setModel(firstModel(name));
  };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
        <NameField
          name="brand"
          labels={["yarn.brand", "yarn.newBrand"]}
          example="YarnArt"
          names={s.brands.map((b) => b.name)}
          value={brand}
          onPick={pickBrand}
        />
        <NameField
          key={brand}
          name="model"
          labels={["yarn.model", "yarn.newModel"]}
          example="Norway"
          names={modelsOf(brand)}
          value={model}
          onPick={setModel}
        />
      </div>
      <div className="grid grid-cols-[1fr_6.5rem] items-end gap-3">
        <Field
          label={t("yarn.color")}
          name="color"
          maxLength={MAX_LENGTH.name}
          placeholder={t("yarn.example", { x: 30 })}
          value={color}
          onChange={(e) => pickColor(e.target.value)}
        />
        <Field
          label={t("yarn.hex")}
          name="hex"
          type="color"
          value={skein.hex}
          onChange={(e) => setSkein({ ...skein, hex: e.target.value })}
        />
      </div>
      <Field
        label={t("yarn.colorName")}
        name="color_name"
        required={false}
        maxLength={MAX_LENGTH.name}
        value={skein.color_name}
        onChange={(e) => setSkein({ ...skein, color_name: e.target.value })}
      />
      {/* key: у найденного цвета свои вес и длина. */}
      <div key={known?.id} className="grid grid-cols-2 gap-3">
        <Field label={t("yarn.skeinG")} name="skein_g" scale={WHOLE} defaultValue={skein.skein_g} />
        <Field label={t("yarn.skeinM")} name="skein_m" scale={WHOLE} defaultValue={skein.skein_m} />
      </div>
      {known && <Note>{t("yarn.known")}</Note>}
      {yarn && <Note>{t("buy.yarnHint")}</Note>}
    </>
  );
}

type NameFieldProps = {
  name: string;
  labels: [pick: Key, add: Key];
  example: string;
  names: string[];
  value: string;
  onPick: (name: string) => void;
};
/** Список названий с пунктом «новое». Пустой список сразу показывает поле ввода. */
function NameField({ name, labels: [label, addLabel], example, names, value, onPick }: NameFieldProps) {
  // Название могли убрать из справочника, а у купленной пряжи оно осталось.
  const isListed = names.some((x) => sameName(x, value)),
    options = value && !isListed ? [value, ...names] : names.map((x) => (sameName(x, value) ? value : x));
  const field = { name, maxLength: MAX_LENGTH.name, placeholder: t("yarn.example", { x: example }) };
  if (!options.length) return <Field label={t(label)} {...field} />;
  return (
    <div className="space-y-3">
      <Select label={t(label)} name={value ? name : undefined} value={value} onChange={(e) => onPick(e.target.value)}>
        {options.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
        <option value="">+ {t(addLabel)}</option>
      </Select>
      {!value && <Field label={t(addLabel)} {...field} autoFocus />}
    </div>
  );
}
