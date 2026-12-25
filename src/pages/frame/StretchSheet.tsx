import { Frame as FrameIcon } from "lucide-react";
import { useState } from "react";
import type { Frame } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, qty, size, today } from "../../lib/format";
import { activeFrames, canvasOf, inStock } from "../../lib/stock";
import { Field, MaterialOptions, Note, Select, Sheet } from "../../ui";

/** Натяжка полотна на свободную раму. onClose получает выбранную раму, чтобы экран показал её. */
export function StretchSheet({ frame, onClose }: { frame: Frame; onClose: (frameId: string) => void }) {
  const { s, act } = useApp();
  const [id, setId] = useState(frame.id);
  const free = activeFrames(s).filter((f) => !canvasOf(s, f)),
    chosen = free.find((f) => f.id === id) ?? frame;
  const nextNumber = (s.canvases[0]?.number ?? 0) + 1;
  return (
    <Sheet
      icon={FrameIcon}
      title={t("frame.stretch")}
      submit={t("frame.stretch")}
      onClose={() => onClose(id)}
      onSubmit={(f) =>
        act("canvas.stretch", {
          frame_id: id,
          number: num(f.number),
          date: f.date,
          material_id: f.material,
        })
      }
    >
      <Select label={t("frames.which")} icon={FrameIcon} value={id} onChange={(e) => setId(e.target.value)}>
        {free.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("frame.number")} name="number" inputMode="numeric" defaultValue={nextNumber} />
        <Field label={t("f.date")} name="date" type="date" defaultValue={today()} />
      </div>
      <Select label={t("f.material")} name="material">
        <MaterialOptions materials={inStock(s, "canvas")} />
      </Select>
      <Note>
        {t("frame.willUse", { q: qty("canvas", chosen.width_cm * chosen.length_cm) })} ({size(chosen)})
      </Note>
    </Sheet>
  );
}
