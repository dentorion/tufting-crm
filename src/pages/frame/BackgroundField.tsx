import { Palette, WandSparkles } from "lucide-react";
import { t } from "../../i18n";
import type { useShapes } from "../../lib/useShapes";
import { ErrorText, Field, SmallButton } from "../../ui";

type Props = { background: ReturnType<typeof useShapes>["background"] };
/** Цвет фона, то есть обрезков: его видно сразу, а если приложение ошиблось, вписывают код или выбирают сам цвет. */
export function BackgroundField({ background }: Props) {
  const { text, code, isManual, isWrong, isMissing, change, finish, reset } = background;
  return (
    <div>
      <div className="flex items-end gap-2">
        <input
          type="color"
          aria-label={t("area.chooseColor")}
          value={code.toLowerCase()}
          onChange={(e) => change(e.target.value.toUpperCase())}
          className="size-12 shrink-0 cursor-pointer rounded-xl border border-field bg-input p-1.5"
        />
        <div className="min-w-0 flex-1">
          <Field
            label={t("area.color")}
            icon={Palette}
            value={text}
            maxLength={20}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={isWrong}
            onChange={(e) => change(e.target.value)}
            onBlur={finish}
          />
        </div>
      </div>
      <ErrorText>{isWrong ? t("area.badColor") : isMissing ? t("area.noColor") : ""}</ErrorText>
      {isManual && <SmallButton icon={WandSparkles} text={t("area.auto")} onClick={reset} />}
    </div>
  );
}
