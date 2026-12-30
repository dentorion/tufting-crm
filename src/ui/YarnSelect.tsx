import { Factory, Palette } from "lucide-react";
import { compareNames } from "../../shared/names";
import type { Yarn } from "../../shared/types";
import { yarnTitle } from "../../shared/yarn";
import { t } from "../i18n";
import { ProductName } from "./basic";
import { Select } from "./form";

const modelOf = (y: Yarn) => `${y.brand} ${y.model}`;

type Props = {
  yarns: Yarn[];
  /** id выбранной пряжи. Пусто: вводят новую. */
  value: string;
  onPick: (id: string) => void;
  /** Нужной нет в списке. like: пряжа, которая была выбрана, у новой часто те же фирма и модель. */
  onNew?: (like?: Yarn) => void;
};
/** Пряжа из списка в два шага: модель, потом цвет по номеру. Одним списком их слишком много. */
export function YarnSelect({ yarns, value, onPick, onNew }: Props) {
  const chosen = yarns.find((y) => y.id === value),
    models = [...new Set(yarns.map(modelOf))].sort(compareNames);
  const colorsOf = (model: string) =>
    yarns.filter((y) => modelOf(y) === model).sort((a, b) => compareNames(a.color, b.color));

  return (
    <div className="space-y-3">
      <Select
        label={t("yarn.which")}
        icon={Factory}
        value={chosen ? modelOf(chosen) : ""}
        onChange={(e) => (e.target.value ? onPick(colorsOf(e.target.value)[0].id) : onNew?.())}
      >
        {models.map((m) => (
          <option key={m}>{m}</option>
        ))}
        {onNew && <option value="">+ {t("yarn.new")}</option>}
      </Select>
      {chosen && (
        <>
          <Select
            label={t("yarn.pickColor")}
            icon={Palette}
            value={value}
            onChange={(e) => (e.target.value ? onPick(e.target.value) : onNew?.(chosen))}
          >
            {colorsOf(modelOf(chosen)).map((y) => (
              <option key={y.id} value={y.id}>
                {[y.color, y.color_name].filter(Boolean).join(" · ")}
              </option>
            ))}
            {onNew && <option value="">+ {t("yarn.newColor")}</option>}
          </Select>
          <ProductName name={yarnTitle(chosen)} yarn={chosen} />
        </>
      )}
    </div>
  );
}
