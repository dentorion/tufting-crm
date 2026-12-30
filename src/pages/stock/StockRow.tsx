import { type LucideIcon, Scale } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "../../i18n";
import { IconTile, SmallButton } from "../../ui";

type Props = { icon?: LucideIcon; title: ReactNode; children?: ReactNode; buttons: ReactNode };
/** Товар на складе: слева название и остаток, справа в той же строке маленькие кнопки. */
export const StockRow = ({ icon, title, children, buttons }: Props) => (
  <div className="flex items-center gap-3 border-b border-line py-3 last:border-0">
    {icon && <IconTile icon={icon} />}
    <div className="min-w-0 flex-1 break-words font-medium">
      {title}
      {children}
    </div>
    <div className="-mr-1 flex shrink-0 @half:mr-0 @half:gap-2">{buttons}</div>
  </div>
);

export const RecountButton = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <SmallButton
    iconOnly
    icon={Scale}
    text={t("recount.short")}
    label={t("recount.doItem", { name })}
    onClick={onClick}
  />
);
