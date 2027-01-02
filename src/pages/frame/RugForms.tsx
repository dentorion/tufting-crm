import { Info, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { isEntered, MAX_LENGTH } from "../../../shared/domain";
import type { Canvas, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, WHOLE } from "../../lib/format";
import { isYarnOut, isRugUsed } from "../../lib/stock";
import { Confirm, Field, Note, Sheet } from "../../ui";

/** Название и габариты: новый ковёр или правка. sizeOptional: у ковра без полотна размер могут не помнить. */
export function RugFields({ rug, sizeOptional }: { rug?: Rug; sizeOptional?: boolean }) {
  const size = {
    scale: WHOLE,
    required: !sizeOptional,
    placeholder: sizeOptional ? t("f.ifKnown") : undefined,
  } as const;
  return (
    <>
      <Field label={t("f.name")} name="name" maxLength={MAX_LENGTH.name} defaultValue={rug?.name} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.width")} name="width" {...size} defaultValue={rug?.width_cm ?? undefined} />
        <Field label={t("f.length")} name="length" {...size} defaultValue={rug?.length_cm ?? undefined} />
      </div>
    </>
  );
}
export const readRug = (f: Record<string, string>) => ({
  name: f.name,
  width_cm: f.width.trim() ? num(f.width) : undefined,
  length_cm: f.length.trim() ? num(f.length) : undefined,
});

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
      onSubmit={(f) =>
        act("rug.edit", { rug_id: rug.id, ...readRug(f), area_cm2: f.area?.trim() ? num(f.area) : null })
      }
    >
      <RugFields rug={rug} sizeOptional={isEntered(rug)} />
      {!isEntered(rug) && (
        <Field
          label={t("area.field")}
          name="area"
          scale={WHOLE}
          required={false}
          placeholder={t("area.bySize")}
          defaultValue={rug.area_cm2 ?? undefined}
        />
      )}
      {isRugUsed(rug) && <Note icon={Info}>{t("rug.editHint")}</Note>}
    </Sheet>
  );
}

/** Удаление, а если нельзя, то объяснение почему. */
export function RemoveRugSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const title = t("del.title", { name: rug.name }),
    // На внесённый ковёр со склада могла уйти только ткань с палочками.
    isUsed = isRugUsed(rug) || s.writeoffs.some((w) => w.rug_id === rug.id),
    refusal = isUsed ? "rug.removeUsed" : isYarnOut(s, rug) ? "rug.removeYarnOut" : null;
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
      <Note>{t(isEntered(rug) ? "rug.removeEntered" : "rug.removeHint")}</Note>
      {rug.photo && <Note danger>{t("rug.removePhoto")}</Note>}
    </Confirm>
  );
}
