import { Palette } from "lucide-react";
import { useState } from "react";
import { MAX_LENGTH } from "../../../../shared/domain";
import type { Yarn } from "../../../../shared/types";
import { DEFAULT_HEX, modelTitle } from "../../../../shared/yarn";
import { t } from "../../../i18n";
import { useActWithConsent } from "../../../lib/api";
import { colorCode, parseColor } from "../../../lib/color";
import { ColorField, ErrorText, Field, Note, Sheet } from "../../../ui";

/** Цвет пряжи. yarn: который правят, без него новый. body: что добавить к запросу. */
export function ColorSheet({ yarn, body, onClose }: { yarn?: Yarn; body: object; onClose: () => void }) {
  const actWithConsent = useActWithConsent();
  const [hex, setHex] = useState((yarn?.hex ?? DEFAULT_HEX).toUpperCase()),
    [code, setCode] = useState(hex);
  const color = parseColor(hex),
    isWrong = !color;
  return (
    <Sheet
      icon={Palette}
      title={yarn ? t("set.color.editTitle") : t("set.color.add")}
      submit={yarn ? undefined : t("add")}
      disabled={isWrong}
      onClose={onClose}
      onSubmit={({ color, color_name }) =>
        actWithConsent(yarn ? "color.edit" : "color.add", { ...body, color, color_name, hex: code.toLowerCase() })
      }
    >
      {yarn && <p className="break-words font-semibold">{modelTitle(yarn)}</p>}
      <Field label={t("yarn.color")} name="color" maxLength={MAX_LENGTH.name} defaultValue={yarn?.color} />
      <Field
        label={t("yarn.colorName")}
        name="color_name"
        required={false}
        maxLength={MAX_LENGTH.name}
        defaultValue={yarn?.color_name}
      />
      <div>
        <ColorField
          label={t("yarn.hex")}
          choose={t("yarn.chooseHex")}
          text={hex}
          code={code}
          isWrong={isWrong}
          onChange={(text) => {
            setHex(text);
            const next = parseColor(text);
            if (next) setCode(colorCode(next));
          }}
          onBlur={() => color && setHex(code)}
        />
        <ErrorText>{isWrong ? t("area.badColor") : ""}</ErrorText>
      </div>
      {yarn && <Note>{t("set.color.editHint")}</Note>}
    </Sheet>
  );
}
