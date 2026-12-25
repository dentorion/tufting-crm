import { useState } from "react";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { Field, Select } from "../../ui";

/** Фирма и её модель из справочника. Новое название вводят тут же, сервер сам добавит его в справочник. */
export function BrandFields({ yarn }: { yarn?: Yarn }) {
  const { s } = useApp();
  // Новую пряжу чаще докупают той же фирмы, что и в прошлый раз.
  const like = yarn ?? s.yarns.at(-1);
  const [brand, setBrand] = useState(like?.brand ?? s.brands[0]?.name ?? "");
  const known = s.brands.find((b) => b.name === brand);
  const models = s.models.filter((m) => m.brand_id === known?.id).map((m) => m.name);
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
      <NameField
        name="brand"
        labels={["yarn.brand", "yarn.newBrand"]}
        names={s.brands.map((b) => b.name)}
        value={brand}
        onPick={setBrand}
      />
      <NameField
        key={brand}
        name="model"
        labels={["yarn.model", "yarn.newModel"]}
        names={models}
        value={like?.brand === brand ? like.model : (models[0] ?? "")}
      />
    </div>
  );
}

type NameFieldProps = {
  name: string;
  labels: [pick: Key, add: Key];
  names: string[];
  value: string;
  onPick?: (name: string) => void;
};
/** Список названий с пунктом «новое». Пустой список сразу показывает поле ввода. */
function NameField({ name, labels: [label, addLabel], names, value, onPick }: NameFieldProps) {
  const [picked, setPicked] = useState(value);
  // Название могли убрать из справочника, а у купленной пряжи оно осталось.
  const options = picked && !names.includes(picked) ? [picked, ...names] : names;
  if (!options.length) return <Field label={t(label)} name={name} maxLength={MAX_LENGTH.name} />;
  return (
    <div className="space-y-3">
      <Select
        label={t(label)}
        name={picked ? name : undefined}
        value={picked}
        onChange={(e) => {
          setPicked(e.target.value);
          onPick?.(e.target.value);
        }}
      >
        {options.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
        <option value="">+ {t(addLabel)}</option>
      </Select>
      {!picked && <Field label={t(addLabel)} name={name} maxLength={MAX_LENGTH.name} autoFocus />}
    </div>
  );
}
