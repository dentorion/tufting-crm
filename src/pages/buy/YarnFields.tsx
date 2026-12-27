import { useState } from "react";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { sameName } from "../../../shared/names";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { Field, Note, Select } from "../../ui";

/** Обычный моток: подставляем в новую пряжу, чтобы реже вводить. */
const DEFAULT_SKEIN = { skein_g: 100, skein_m: 100, hex: "#d8c3a5" };

type Props = {
  /** Пряжа, описание которой правят. Без неё вводят новую. */
  yarn?: Yarn;
  /** Вес мотков в закупке, которую правят. */
  skein_g?: number | null;
};
/** Описание пряжи. Фирма и модель из справочника, цвета подсказываем те, что уже покупали. */
export function YarnFields({ yarn, skein_g }: Props) {
  const { s } = useApp();
  // Новую пряжу чаще докупают той же фирмы, что и в прошлый раз.
  const like = yarn ?? s.yarns.at(-1);
  const modelsOf = (brand: string) => {
    const known = s.brands.find((b) => sameName(b.name, brand));
    return s.models.filter((m) => m.brand_id === known?.id).map((m) => m.name);
  };
  const firstModel = (brand: string) => (like && sameName(like.brand, brand) ? like.model : (modelsOf(brand)[0] ?? ""));

  const [brand, setBrand] = useState(like?.brand ?? s.brands[0]?.name ?? ""),
    [model, setModel] = useState(() => firstModel(brand)),
    [color, setColor] = useState(yarn?.color ?? ""),
    [skein, setSkein] = useState({ ...DEFAULT_SKEIN, ...yarn, ...(skein_g && { skein_g }) });
  // При правке цвета не подсказываем: выбор другого цвета переименовал бы эту пряжу.
  const bought = yarn ? [] : s.yarns.filter((y) => sameName(y.brand, brand) && sameName(y.model, model)),
    known = bought.find((y) => sameName(y.color, color));

  const pickColor = (text: string) => {
    setColor(text);
    const found = bought.find((y) => sameName(y.color, text));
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
      {bought.length > 0 && (
        <div role="group" aria-label={t("yarn.bought")} className="space-y-2 text-sm text-muted">
          {t("yarn.bought")}
          <div className="flex flex-wrap gap-2">
            {bought.map((y) => (
              <button
                key={y.id}
                type="button"
                aria-pressed={y === known}
                onClick={() => pickColor(y.color)}
                className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-line bg-raised px-3 font-medium text-ink transition hover:border-muted aria-pressed:border-accent aria-pressed:text-accent"
              >
                <span
                  aria-hidden
                  className="size-4 shrink-0 rounded border border-edge"
                  style={{ background: y.hex }}
                />
                <span className="truncate">{y.color}</span>
              </button>
            ))}
          </div>
        </div>
      )}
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
      {/* key: у найденного цвета свои вес и длина. */}
      <div key={known?.id} className="grid grid-cols-2 gap-3">
        <Field label={t("yarn.skeinG")} name="skein_g" inputMode="numeric" defaultValue={skein.skein_g} />
        <Field label={t("yarn.skeinM")} name="skein_m" inputMode="numeric" defaultValue={skein.skein_m} />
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
