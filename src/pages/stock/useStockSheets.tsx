import { PackageMinus } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { MaterialKind } from "../../../shared/domain";
import type { Material } from "../../../shared/types";
import { t } from "../../i18n";
import { Button } from "../../ui";
import { RecountMenu } from "./RecountMenu";
import { RecountSheet } from "./RecountSheet";
import { WriteOffSheet } from "./WriteOffSheet";

/** «Списать» и «⋯» с пересчётом: одинаковы у клея, других материалов и инструментов.
 *  buttons ставят в строку, sheet после списка: окно остаётся, даже если строка пропала. */
export function useStockSheets(kind: MaterialKind): { buttons: (m: Material) => ReactNode; sheet: ReactNode } {
  const [open, setOpen] = useState<{ sheet: "writeOff" | "recount"; id: string } | null>(null);
  const close = () => setOpen(null);
  return {
    buttons: (m) => (
      <>
        <Button
          icon={PackageMinus}
          aria-label={t("off.doItem", { name: m.name })}
          onClick={() => setOpen({ sheet: "writeOff", id: m.id })}
        >
          {t("off.do")}
        </Button>
        <RecountMenu name={m.name} onRecount={() => setOpen({ sheet: "recount", id: m.id })} />
      </>
    ),
    sheet: (
      <>
        {open?.sheet === "writeOff" && <WriteOffSheet target={{ kind, id: open.id }} onClose={close} />}
        {open?.sheet === "recount" && <RecountSheet kind={kind} id={open.id} onClose={close} />}
      </>
    ),
  };
}
