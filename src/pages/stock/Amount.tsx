import { Grid2x2, Hash, MoveHorizontal, MoveVertical, Ruler } from "lucide-react";
import { type ReactNode, useState } from "react";
import { isCloth, isWeighed, type Kind, UNIT } from "../../../shared/domain";
import { t } from "../../i18n";
import { exact, num } from "../../lib/format";
import { Choice, Field } from "../../ui";

/** Введённое количество в единицах склада. Ткань можно указать длиной и шириной куска. */
export function useAmount(kind: Kind) {
  const [bySize, setBySize] = useState(false),
    [amount, setAmount] = useState(""),
    [length, setLength] = useState(""),
    [width, setWidth] = useState("");
  const isSize = isCloth(kind) && bySize;
  const clear = () => {
    setAmount("");
    setLength("");
    setWidth("");
  };
  const q = isSize ? num(length) * num(width) : (isWeighed(kind) ? num : exact)(amount, UNIT[kind]);
  return { kind, q, isSize, setBySize, amount, setAmount, length, setLength, width, setWidth, clear };
}

type Props = { value: ReturnType<typeof useAmount>; label: string; children?: ReactNode };
/** children: кнопка рядом с полем. */
export function AmountFields({ value: v, label, children }: Props) {
  return (
    <>
      {isCloth(v.kind) && (
        <Choice
          label={t("off.how")}
          value={v.isSize}
          onChange={(isSize) => {
            v.setBySize(isSize);
            v.clear();
          }}
          items={[
            [false, t("off.byArea"), Grid2x2],
            [true, t("off.bySize"), Ruler],
          ]}
        />
      )}
      {v.isSize ? (
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("f.length")}
            icon={MoveVertical}
            inputMode="numeric"
            value={v.length}
            onChange={(e) => v.setLength(e.target.value)}
          />
          <Field
            label={t("f.width")}
            icon={MoveHorizontal}
            inputMode="numeric"
            value={v.width}
            onChange={(e) => v.setWidth(e.target.value)}
          />
        </div>
      ) : (
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <Field
              label={label}
              icon={Hash}
              inputMode="decimal"
              value={v.amount}
              onChange={(e) => v.setAmount(e.target.value)}
            />
          </div>
          {children}
        </div>
      )}
    </>
  );
}
