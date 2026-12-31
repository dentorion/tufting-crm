import { PackageMinus, PackageOpen, Plus, Scale } from "lucide-react";
import { useState } from "react";
import { type Kind, type MaterialKind, RUG_KINDS } from "../../../shared/domain";
import type { Material } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, qty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock, knownYarns, outOfStock, yarnsGone } from "../../lib/stock";
import { Cabinet, Card, Chips, Confirm, Field, KindIcon, Muted, Note, Sheet, SmallButton, YarnSelect } from "../../ui";
import { GlueShelf } from "./GlueShelf";
import { OutOfStock } from "./OutOfStock";
import { RecountSheet } from "./RecountSheet";
import { StockRow } from "./StockRow";
import { useStockSheets } from "./useStockSheets";
import { WriteOffSheet } from "./WriteOffSheet";
import { YarnInWork } from "./YarnInWork";

export function Materials({ kind, onKind }: { kind: Kind; onKind: (k: Kind) => void }) {
  return (
    <>
      <Chips value={kind} onChange={onKind} items={RUG_KINDS.map((k) => [k, t(`kind.${k}`), <KindIcon kind={k} />])} />
      {kind === "yarn" ? <YarnShelf /> : kind === "glue" ? <GlueShelf /> : <MaterialList kind={kind} />}
    </>
  );
}

/** Материалы или инструменты одного вида с остатком и кнопкой списания. У клея-спрея ещё и отметка, что банка закончилась. */
export function MaterialList({ kind }: { kind: MaterialKind }) {
  const { s, act } = useApp();
  const { buttons, sheet } = useStockSheets(kind),
    [empty, setEmpty] = useState<Material | null>(null);
  const list = inStock(s, kind),
    // Инструмент не расходуется: списали старый, значит, он просто больше не нужен.
    out = kind === "tool" ? [] : outOfStock(s, kind);
  return (
    <>
      <Card>
        {!list.length && <Muted>{t(out.length ? "stock.none" : "empty")}</Muted>}
        {list.map((m) => (
          <StockRow key={m.id} kind={kind} title={m.name} buttons={buttons(m)}>
            <div className="flex flex-wrap items-center gap-x-3">
              <span className="text-lg font-bold">{qty(kind, m.qty)}</span>
              {kind === "spray" && (
                <SmallButton icon={kindIcon.spray} text={t("spray.empty")} onClick={() => setEmpty(m)} />
              )}
            </div>
          </StockRow>
        ))}
      </Card>
      <OutOfStock kind={kind} items={out} />
      {empty && (
        <Confirm
          icon={kindIcon.spray}
          title={t("spray.emptyTitle", { name: empty.name })}
          submit={t("spray.emptySubmit")}
          onClose={() => setEmpty(null)}
          onConfirm={() => act("spray.empty", { material_id: empty.id })}
        >
          <Note>{t("spray.emptyHint")}</Note>
        </Confirm>
      )}
      {sheet}
    </>
  );
}

function YarnShelf() {
  const { s } = useApp();
  const [open, setOpen] = useState<"add" | "writeOff" | "recount" | null>(null),
    [yarnId, setYarnId] = useState<string>();
  /** Без id пряжу выбирают в окне. */
  const recount = (id?: string) => {
    setYarnId(id);
    setOpen("recount");
  };
  const isEmpty = !s.skeins.some((k) => k.state === "shelf");
  return (
    <>
      <Card>
        {knownYarns(s).length ? (
          <>
            {isEmpty && <Muted>{t("stock.none")}</Muted>}
            <Cabinet yarns={s.yarns} skeins={s.skeins} onOpen={(k) => recount(k.yarn_id)} />
            <div className="mt-4 flex flex-wrap gap-x-2">
              <SmallButton icon={Plus} text={t("yarn.addOpen")} onClick={() => setOpen("add")} />
              {!isEmpty && <SmallButton icon={PackageMinus} text={t("off.do")} onClick={() => setOpen("writeOff")} />}
              <SmallButton icon={Scale} text={t("recount.short")} label={t("recount.do")} onClick={() => recount()} />
            </div>
          </>
        ) : (
          <Muted>{t("empty")}</Muted>
        )}
      </Card>
      <YarnInWork />
      <OutOfStock kind="yarn" items={yarnsGone(s).map((yarn) => ({ id: yarn.id, name: yarnName(yarn), yarn }))} />
      {open === "add" && <AddOpenSheet onClose={() => setOpen(null)} />}
      {open === "writeOff" && <WriteOffSheet target={{ kind: "yarn" }} onClose={() => setOpen(null)} />}
      {open === "recount" && <RecountSheet kind="yarn" id={yarnId} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Начатый моток, которого ещё нет в учёте. */
function AddOpenSheet({ onClose }: { onClose: () => void }) {
  const { s, act } = useApp();
  const yarns = knownYarns(s),
    [picked, setPicked] = useState(yarns[0]?.id ?? "");
  return (
    <Sheet
      icon={PackageOpen}
      submitIcon={Plus}
      title={t("yarn.addOpen")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) => act("yarn.add_open", { yarn_id: picked, weight_g: num(f.w) })}
    >
      <Note>{t("yarn.addOpenHint")}</Note>
      <YarnSelect yarns={yarns} value={picked} onPick={setPicked} />
      <Field label={t("yarn.weight")} name="w" inputMode="numeric" />
    </Sheet>
  );
}
