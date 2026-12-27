import { useState } from "react";
import { t } from "../../i18n";
import { choosePalette, PALETTES, type Palette, savedPalette } from "../../lib/palette";
import { Card, Muted } from "../../ui";
import { PickButton } from "./PickButton";

/** Цвета приложения. Выбор хранится на этом устройстве. */
export function PalettePicker() {
  const [chosen, setChosen] = useState(savedPalette);
  const pick = (palette: Palette) => {
    choosePalette(palette);
    setChosen(palette);
  };
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="font-semibold">{t("palette.title")}</h2>
        <Muted>{t("palette.hint")}</Muted>
      </div>
      <div role="group" aria-label={t("palette.title")} className="flex flex-wrap gap-2 max-sm:w-full">
        {(Object.keys(PALETTES) as Palette[]).map((palette) => (
          <PickButton
            key={palette}
            chosen={palette === chosen}
            onClick={() => pick(palette)}
            className="flex-col items-start justify-center gap-1.5 whitespace-nowrap px-4 py-2"
          >
            {t(`palette.${palette}`)}
            <span aria-hidden className="flex gap-1.5">
              {PALETTES[palette].map((color) => (
                <span
                  key={color}
                  className="size-4 rounded-full border border-edge"
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
          </PickButton>
        ))}
      </div>
    </Card>
  );
}
