import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { USER_ICONS, type UserIcon as Icon } from "../../../../shared/domain";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { ErrorText, UserIcon } from "../../../ui";

/** Иконка того, кто работает. Нажатие сразу сохраняет. */
export function IconPicker() {
  const { me, setIcon } = useApp();
  const [error, setError] = useState("");
  const pick = (icon: Icon) => {
    setError("");
    setIcon(icon).catch((e: Error) => setError(e.message));
  };
  return (
    <div className="space-y-3">
      <div className="grid max-w-md grid-cols-2 gap-3">
        {USER_ICONS.map((icon) => (
          <button
            type="button"
            key={icon}
            aria-pressed={icon === me.icon}
            onClick={() => pick(icon)}
            className="group relative flex flex-col items-center gap-3 rounded-2xl border border-line bg-raised p-5 font-medium transition hover:border-muted active:scale-[.98] aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:font-semibold aria-pressed:text-accent"
          >
            <CircleCheck aria-hidden className="absolute right-3 top-3 hidden size-5 group-aria-pressed:block" />
            <UserIcon icon={icon} className="size-24" />
            {t(`icon.${icon}`)}
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
