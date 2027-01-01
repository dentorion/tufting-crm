import { WandSparkles } from "lucide-react";
import { t } from "../../i18n";
import type { useShapes } from "../../lib/useShapes";
import { ColorField, ErrorText, SmallButton } from "../../ui";

type Props = { background: ReturnType<typeof useShapes>["background"] };
/** Цвет фона, то есть обрезков: его видно сразу, а если приложение ошиблось, вписывают код или выбирают сам цвет. */
export function BackgroundField({ background }: Props) {
  const { text, code, isManual, isWrong, isMissing, change, finish, reset } = background;
  return (
    <div>
      <ColorField
        label={t("area.color")}
        choose={t("area.chooseColor")}
        text={text}
        code={code}
        isWrong={isWrong}
        onChange={change}
        onBlur={finish}
      />
      <ErrorText>{isWrong ? t("area.badColor") : isMissing ? t("area.noColor") : ""}</ErrorText>
      {isManual && <SmallButton icon={WandSparkles} text={t("area.auto")} onClick={reset} />}
    </div>
  );
}
