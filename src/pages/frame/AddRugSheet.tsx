import { Plus } from "lucide-react";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Canvas } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num } from "../../lib/format";
import { Field, Sheet } from "../../ui";

/** Новый ковёр на натянутом полотне. */
export function AddRugSheet({ canvas, onClose }: { canvas: Canvas; onClose: () => void }) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Plus}
      submitIcon={Plus}
      title={t("frame.addRug")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) =>
        act("rug.add", {
          canvas_id: canvas.id,
          name: f.name,
          width_cm: num(f.width),
          length_cm: num(f.length),
        })
      }
    >
      <Field label={t("f.name")} name="name" maxLength={MAX_LENGTH.name} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("f.width")} name="width" inputMode="numeric" />
        <Field label={t("f.length")} name="length" inputMode="numeric" />
      </div>
    </Sheet>
  );
}
