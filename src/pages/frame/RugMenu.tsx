import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { Menu } from "../../ui";
import { EditRugSheet, RemoveRugSheet } from "./RugForms";

/** «⋯» у ковра на раме: изменить и удалить. */
export function RugMenu({ rug }: { rug: Rug }) {
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Menu
        label={`${t("frame.more")}: ${rug.name}`}
        items={[
          { icon: Pencil, label: t("rug.edit"), onClick: () => setOpen("edit") },
          { icon: Trash2, label: t("rug.remove"), danger: true, onClick: () => setOpen("remove") },
        ]}
      />
      {open === "edit" && <EditRugSheet rug={rug} onClose={close} />}
      {open === "remove" && <RemoveRugSheet rug={rug} onClose={close} />}
    </>
  );
}
