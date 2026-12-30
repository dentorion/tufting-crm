import { useState } from "react";
import { USER_ICONS, type UserIcon as Icon } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { ErrorText, UserIcon } from "../../ui";
import { PickButton } from "./PickButton";

/** Иконка того, кто работает. Нажатие сразу сохраняет. */
export function IconPicker() {
  const { me, setIcon } = useApp();
  const [error, setError] = useState("");
  const pick = (icon: Icon) => {
    setError("");
    setIcon(icon).catch((e: Error) => setError(e.message));
  };
  return (
    <div>
      <div role="group" aria-label={t("icon.pick")} className="flex flex-wrap gap-2">
        {USER_ICONS.map((icon) => (
          <PickButton
            key={icon}
            chosen={icon === me.icon}
            onClick={() => pick(icon)}
            className="items-center gap-2.5 py-1.5 pl-2 pr-4"
          >
            <UserIcon icon={icon} className="size-10" />
            {t(`icon.${icon}`)}
          </PickButton>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
