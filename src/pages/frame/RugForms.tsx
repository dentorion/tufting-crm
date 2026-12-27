import { Info, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num } from "../../lib/format";
import { isYarnOut, isRugUsed } from "../../lib/stock";
import { Confirm, Field, Note, Sheet } from "../../ui";

/** Название и габариты: новый ковёр на полотне или правка. */
function RugFields({ rug }: { rug?: Rug }) {
  return (
    <>
      <Field label={t("f.name")} name="name" maxLength={MAX_LENGTH.name} defaultValue={rug?.name} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.width")} name="width" inputMode="numeric" defaultValue={rug?.width_cm} />
        <Field label={t("f.length")} name="length" inputMode="numeric" defaultValue={rug?.length_cm} />
      </div>
    </>
  );
}
const readRug = (f: Record<string, string>) => ({ name: f.name, width_cm: num(f.width), length_cm: num(f.length) });

export function AddRugSheet({ canvas, onClose }: { canvas: Canvas; onClose: () => void }) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Plus}
      submitIcon={Plus}
      title={t("frame.addRug")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) => act("rug.add", { canvas_id: canvas.id, ...readRug(f) })}
    >
      <RugFields />
    </Sheet>
  );
}

type RugSheetProps = { rug: Rug; onClose: () => void };
/** Правка доступна на любом этапе. Уже списанные материалы она не меняет. */
export function EditRugSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Pencil}
      title={t("rug.edit")}
      onClose={onClose}
      onSubmit={(f) => act("rug.edit", { rug_id: rug.id, ...readRug(f) })}
    >
      <RugFields rug={rug} />
      {isRugUsed(rug) && <Note icon={Info}>{t("rug.editHint")}</Note>}
    </Sheet>
  );
}

/** Удаление, а если нельзя, то объяснение почему. */
export function RemoveRugSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const title = t("del.title", { name: rug.name }),
    refusal = isRugUsed(rug) ? "rug.removeUsed" : isYarnOut(s, rug) ? "rug.removeYarnOut" : null;
  if (refusal)
    return (
      <Sheet danger icon={Trash2} title={title} onClose={onClose}>
        <Note danger icon={TriangleAlert}>
          {t(refusal)}
        </Note>
      </Sheet>
    );
  return (
    <Confirm title={title} onClose={onClose} onConfirm={() => act("rug.remove", { rug_id: rug.id })}>
      <Note>{t("rug.removeHint")}</Note>
    </Confirm>
  );
}
