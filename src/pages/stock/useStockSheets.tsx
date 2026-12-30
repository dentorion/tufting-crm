import { PackageMinus } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { MaterialKind } from "../../../shared/domain";
import type { Material } from "../../../shared/types";
import { t } from "../../i18n";
import { SmallButton } from "../../ui";
import { RecountSheet } from "./RecountSheet";
import { RecountButton } from "./StockRow";
import { WriteOffSheet } from "./WriteOffSheet";

/** «Списать» и «Пересчитать»: одинаковы у клея, других материалов и инструментов.
 *  buttons ставят в строку, sheet после списка: окно остаётся, даже если строка пропала. */
export function useStockSheets(kind: MaterialKind): { buttons: (m: Material) => ReactNode; sheet: ReactNode } {
  const [open, setOpen] = useState<{ sheet: "writeOff" | "recount"; id: string } | null>(null);
  const close = () => setOpen(null);
  return {
    buttons: (m) => (
      <>
        <SmallButton
          iconOnly
          icon={PackageMinus}
          text={t("off.do")}
          label={t("off.doItem", { name: m.name })}
          onClick={() => setOpen({ sheet: "writeOff", id: m.id })}
        />
        <RecountButton name={m.name} onClick={() => setOpen({ sheet: "recount", id: m.id })} />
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
