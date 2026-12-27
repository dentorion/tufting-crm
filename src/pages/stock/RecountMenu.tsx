import { ClipboardCheck } from "lucide-react";
import { t } from "../../i18n";
import { Menu } from "../../ui";

/** «⋯» у материала. Рядом со «Списать» на телефоне ещё одной кнопке тесно. */
export const RecountMenu = ({ name, onRecount }: { name: string; onRecount: () => void }) => (
  <Menu
    label={`${t("frame.more")}: ${name}`}
    items={[{ icon: ClipboardCheck, label: t("recount.do"), onClick: onRecount }]}
  />
);
