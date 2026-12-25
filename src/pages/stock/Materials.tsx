import { PackageMinus, PackageOpen, Plus, Scale } from "lucide-react";
import { useState } from "react";
import type { Kind, MaterialKind } from "../../../shared/domain";
import type { Material, Skein } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, qty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { STOCK_KINDS } from "../../lib/stock";
import { Button, Cabinet, Card, Chips, Confirm, Field, IconTile, Muted, Note, Row, Select, Sheet } from "../../ui";
import { GlueShelf } from "./GlueShelf";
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
  const [writeOff, setWriteOff] = useState<string | null>(null),
    [empty, setEmpty] = useState<Material | null>(null);
  const list = s.materials.filter((m) => m.kind === kind);
  return (
    <>
      <Card>
        {!list.length && <Muted>{t("empty")}</Muted>}
        {list.map((m) => (
          <Row key={m.id}>
            <IconTile icon={kindIcon[kind]} />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-32 flex-1 break-words font-medium">
                {m.name}
                <div className={`text-lg font-bold ${m.qty ? "" : "text-accent"}`}>{qty(kind, m.qty)}</div>
              </div>
              {m.qty > 0 && (
                <div className="flex flex-wrap gap-2">
                  {kind === "spray" && (
                    <Button soft icon={kindIcon.spray} onClick={() => setEmpty(m)}>
                      {t("spray.empty")}
                    </Button>
                  )}
                  <Button
                    icon={PackageMinus}
                    aria-label={t("off.doItem", { name: m.name })}
                    onClick={() => setWriteOff(m.id)}
                  >
                    {t("off.do")}
                  </Button>
                </div>
              )}
            </div>
          </Row>
        ))}
      </Card>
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
      {writeOff && <WriteOffSheet target={{ kind, id: writeOff }} onClose={() => setWriteOff(null)} />}
    </>
  );
}

function YarnShelf() {
  const { s } = useApp();
  const [adjusting, setAdjusting] = useState<Skein | null>(null),
    [open, setOpen] = useState<"add" | "writeOff" | null>(null);
  return (
    <>
      <Card>
        {s.yarns.length ? (
          <>
            <Cabinet yarns={s.yarns} skeins={s.skeins} onOpen={setAdjusting} />
            <div className="mt-5 flex flex-wrap gap-2">
              <Button icon={Plus} onClick={() => setOpen("add")}>
                {t("yarn.addOpen")}
              </Button>
              {s.skeins.some((k) => k.state === "shelf") && (
                <Button icon={PackageMinus} onClick={() => setOpen("writeOff")}>
                  {t("off.do")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <Muted>{t("empty")}</Muted>
        )}
      </Card>
      <YarnInWork />
      {adjusting && <AdjustSheet skein={adjusting} onClose={() => setAdjusting(null)} />}
      {open === "add" && <AddOpenSheet onClose={() => setOpen(null)} />}
      {open === "writeOff" && <WriteOffSheet target={{ kind: "yarn" }} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Исправление веса. Ноль убирает моток со склада, поэтому сначала переспрашивает. */
function AdjustSheet({ skein, onClose }: { skein: Skein; onClose: () => void }) {
  const { s, act } = useApp();
  const [dropping, setDropping] = useState(false);
  const save = (weight_g: number) => act("skein.adjust", { skein_id: skein.id, weight_g });
  if (dropping)
    return (
      <Confirm
        title={t("yarn.dropTitle", { name: yarnName(s.yarns.find((y) => y.id === skein.yarn_id)!) })}
        submit={t("yarn.drop")}
        onClose={onClose}
        onConfirm={() => save(0)}
      >
        <Note danger>{t("yarn.dropHint", { g: skein.weight_g })}</Note>
      </Confirm>
    );
  return (
    <Sheet
      icon={Scale}
      title={t("yarn.adjust")}
      onClose={onClose}
      onSubmit={async (f) => {
        const weight = num(f.w);
        if (weight !== 0) return save(weight);
        setDropping(true);
        return "stay";
      }}
    >
      <Field label={t("yarn.weight")} name="w" inputMode="numeric" defaultValue={skein.weight_g} />
      <Note>{t("yarn.adjustHint")}</Note>
    </Sheet>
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
        {s.yarns.map((y) => (
          <option key={y.id} value={y.id}>
            {yarnName(y)}
          </option>
        ))}
      </Select>
      <Field label={t("yarn.weight")} name="w" inputMode="numeric" />
    </Sheet>
  );
}
