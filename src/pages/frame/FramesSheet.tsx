import { Frame as FrameIcon, Pencil, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { MAX_LENGTH } from "../../../shared/domain";
import type { Frame } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num } from "../../lib/format";
import { activeFrames, canvasOf, rugsOf } from "../../lib/stock";
import { Button, Confirm, Field, IconTile, Muted, Note, Row, Sheet } from "../../ui";

const frameSize = (f: Frame) => t("frames.size", { w: f.width_cm, l: f.length_cm, ww: f.work_w_cm, wl: f.work_l_cm });

/** Удаление рамы без ковров. Натянутое полотно списывается вместе с ней. */
export function RemoveFrame({ frame, onClose }: { frame: Frame; onClose: () => void }) {
  const { s, act } = useApp();
  const canvas = canvasOf(s, frame);
  return (
    <Confirm
      title={t("frames.removeTitle", { name: frame.name })}
      onClose={onClose}
      onConfirm={() => act("frame.remove", { frame_id: frame.id, canvas_id: canvas?.id })}
    >
      {canvas ? (
        <Note danger icon={TriangleAlert}>
          <p className="font-semibold">{t("frames.scrapHint", { n: canvas.number })}</p>
          <p className="mt-1">{t("frames.scrapUndo")}</p>
        </Note>
      ) : (
        <Note>{t("frames.removeHint")}</Note>
      )}
    </Confirm>
  );
}

/** Окно со списком рам. Добавление и правка открываются вместо списка, потом возвращают к нему. */
export function FramesSheet({ onClose }: { onClose: () => void }) {
  const { s } = useApp();
  const [form, setForm] = useState<Frame | "new" | null>(null),
    [removing, setRemoving] = useState<Frame | null>(null);
  const frames = activeFrames(s);
  if (form) return <FrameForm frame={form === "new" ? null : form} onClose={() => setForm(null)} />;
  return (
    <>
      <Sheet icon={FrameIcon} title={t("frames.title")} onClose={onClose}>
        {!frames.length && <Muted>{t("frames.none")}</Muted>}
        <div>
          {frames.map((f) => (
            <FrameRow key={f.id} frame={f} onEdit={() => setForm(f)} onRemove={() => setRemoving(f)} />
          ))}
        </div>
        <Button primary icon={Plus} className="w-full" onClick={() => setForm("new")}>
          {t("frames.add")}
        </Button>
      </Sheet>
      {removing && <RemoveFrame frame={removing} onClose={() => setRemoving(null)} />}
    </>
  );
}

function FrameRow({ frame: f, onEdit, onRemove }: { frame: Frame; onEdit: () => void; onRemove: () => void }) {
  const { s } = useApp();
  const canvas = canvasOf(s, f),
    rugs = rugsOf(s, canvas);
  return (
    <Row>
      <IconTile icon={FrameIcon} tone={canvas ? "accent" : undefined} />
      <div className="min-w-0 flex-1 text-left">
        <span className="break-words font-semibold">{f.name}</span>
        <Muted>{frameSize(f)}</Muted>
        <Muted>{canvas ? t("frames.busy", { n: canvas.number, count: rugs.length }) : t("frames.free")}</Muted>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button icon={Pencil} aria-label={`${t("frames.edit")}: ${f.name}`} className="px-3" onClick={onEdit} />
        {!rugs.length && (
          <Button
            icon={Trash2}
            aria-label={`${t("frames.remove")}: ${f.name}`}
            className="px-3 text-danger"
            onClick={onRemove}
          />
        )}
      </div>
    </Row>
  );
}

export function FrameForm({ frame, onClose }: { frame: Frame | null; onClose: () => void }) {
  const { act } = useApp();
  const save = (f: Record<string, string>) => {
    const body = {
      name: f.name,
      width_cm: num(f.width),
      length_cm: num(f.length),
      work_w_cm: num(f.work_w),
      work_l_cm: num(f.work_l),
    };
    return frame ? act("frame.edit", { ...body, frame_id: frame.id }) : act("frame.add", body);
  };
  return (
    <Sheet
      icon={frame ? Pencil : Plus}
      title={t(frame ? "frames.edit" : "frames.add")}
      onClose={onClose}
      onSubmit={save}
    >
      <Field label={t("frames.name")} name="name" maxLength={MAX_LENGTH.frameName} defaultValue={frame?.name} />
      <SizeFields
        legend={t("frames.physical")}
        names={["width", "length"]}
        values={[frame?.width_cm, frame?.length_cm]}
      />
      <SizeFields
        legend={t("frames.work")}
        names={["work_w", "work_l"]}
        values={[frame?.work_w_cm, frame?.work_l_cm]}
      />
      <Note>{t("frames.workHint")}</Note>
    </Sheet>
  );
}

type Pair<T> = [width: T, length: T];
const SizeFields = ({
  legend,
  names: [w, l],
  values: [width, length],
}: {
  legend: string;
  names: Pair<string>;
  values: Pair<number | undefined>;
}) => (
  <fieldset>
    <legend className="font-semibold">{legend}</legend>
    <div className="mt-1 grid grid-cols-2 gap-3">
      <Field label={t("frames.w")} name={w} inputMode="numeric" defaultValue={width} />
      <Field label={t("frames.l")} name={l} inputMode="numeric" defaultValue={length} />
    </div>
  </fieldset>
);
