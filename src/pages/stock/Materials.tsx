import { ClipboardCheck, PackageMinus, PackageOpen, Plus } from "lucide-react";
import { useState } from "react";
import type { Kind, MaterialKind } from "../../../shared/domain";
import type { Material } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, qty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock, outOfStock, productsOf, STOCK_KINDS, yarnsGone } from "../../lib/stock";
import {
  Button,
  Cabinet,
  Card,
  Chips,
  Confirm,
  Field,
  IconTile,
  Muted,
  Note,
  Options,
  Row,
  Select,
  Sheet,
} from "../../ui";
import { GlueShelf } from "./GlueShelf";
import { OutOfStock } from "./OutOfStock";
import { RecountSheet } from "./RecountSheet";
import { useStockSheets } from "./useStockSheets";
import { WriteOffSheet } from "./WriteOffSheet";
import { YarnInWork } from "./YarnInWork";

export function Materials({ kind, onKind }: { kind: Kind; onKind: (k: Kind) => void }) {
  return (
    <>
      <Chips value={kind} onChange={onKind} items={STOCK_KINDS.map((k) => [k, t(`kind.${k}`), kindIcon[k]])} />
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
    out = outOfStock(s, kind);
  return (
    <>
      <Card>
        {!list.length && <Muted>{t(out.length ? "stock.none" : "empty")}</Muted>}
        {list.map((m) => (
          <Row key={m.id}>
            <IconTile icon={kindIcon[kind]} />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-32 flex-1 break-words font-medium">
                {m.name}
                <div className="text-lg font-bold">{qty(kind, m.qty)}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {kind === "spray" && (
                  <Button soft icon={kindIcon.spray} onClick={() => setEmpty(m)}>
                    {t("spray.empty")}
                  </Button>
                )}
                {buttons(m)}
              </div>
            </div>
          </Row>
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
        {s.yarns.length ? (
          <>
            {isEmpty && <Muted>{t("stock.none")}</Muted>}
            <Cabinet yarns={s.yarns} skeins={s.skeins} onOpen={(k) => recount(k.yarn_id)} />
            <div className="mt-5 flex flex-wrap gap-2">
              <Button icon={Plus} onClick={() => setOpen("add")}>
                {t("yarn.addOpen")}
              </Button>
              {!isEmpty && (
                <Button icon={PackageMinus} onClick={() => setOpen("writeOff")}>
                  {t("off.do")}
                </Button>
              )}
              <Button icon={ClipboardCheck} onClick={() => recount()}>
                {t("recount.do")}
              </Button>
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
  return (
    <Sheet
      icon={PackageOpen}
      submitIcon={Plus}
      title={t("yarn.addOpen")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) => act("yarn.add_open", { yarn_id: f.yarn, weight_g: num(f.w) })}
    >
      <Note>{t("yarn.addOpenHint")}</Note>
      <Select label={t("yarn.which")} name="yarn">
        <Options items={productsOf(s, "yarn")} />
      </Select>
      <Field label={t("yarn.weight")} name="w" inputMode="numeric" />
    </Sheet>
  );
}
