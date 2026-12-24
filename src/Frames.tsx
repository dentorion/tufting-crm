import { Frame as FrameIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { type Frame, num, onFrame, useApp } from "./api";
import { t } from "./i18n";
import { Button, Field, IconTile, Muted, Note, Row, Sheet } from "./ui";

/** Окно со списком рам. Добавление и правка открываются вместо списка, потом возвращают к нему. */
export function Frames({ onClose }: { onClose: () => void }) {
  const { s, act } = useApp();
  const [form, setForm] = useState<Frame | "new" | null>(null), [error, setError] = useState("");
  const frames = s.frames.filter((f) => !f.removed);
  if (form) {
    const f = form === "new" ? null : form;
    return <Sheet key="form" icon={f ? Pencil : Plus} title={t(f ? "frames.edit" : "frames.add")} onClose={() => setForm(null)} onSubmit={(v) => {
      const body = { name: v.name, width_cm: num(v.width), length_cm: num(v.length), work_w_cm: num(v.work_w), work_l_cm: num(v.work_l) };
      return f ? act("frame.edit", { ...body, frame_id: f.id }) : act("frame.add", body);
    }}>
      <Field label={t("frames.name")} name="name" maxLength={60} defaultValue={f?.name} />
      {([["physical", "width", "length", f?.width_cm, f?.length_cm], ["work", "work_w", "work_l", f?.work_w_cm, f?.work_l_cm]] as const).map(([k, w, l, dw, dl]) =>
        <fieldset key={k}><legend className="font-semibold">{t(`frames.${k}`)}</legend><div className="mt-1 grid grid-cols-2 gap-3"><Field label={t("frames.w")} name={w} inputMode="numeric" defaultValue={dw} /><Field label={t("frames.l")} name={l} inputMode="numeric" defaultValue={dl} /></div></fieldset>)}
      <Note>{t("frames.workHint")}</Note>
    </Sheet>;
  }
  return <Sheet key="list" icon={FrameIcon} title={t("frames.title")} onClose={onClose}>
    {!frames.length && <Muted>{t("frames.none")}</Muted>}
    <div>{frames.map((f) => {
      const canvas = s.canvases.find((c) => c.frame_id === f.id && onFrame(c));
      return <Row key={f.id}><IconTile icon={FrameIcon} tone={canvas ? "accent" : undefined} /><div className="min-w-0 flex-1 text-left"><span className="break-words font-semibold">{f.name}</span><Muted>{t("frames.size", { w: f.width_cm, l: f.length_cm, ww: f.work_w_cm, wl: f.work_l_cm })}</Muted><Muted>{canvas ? t("frames.busy", { n: canvas.number }) : t("frames.free")}</Muted></div>
        <div className="flex flex-wrap justify-end gap-2"><Button icon={Pencil} aria-label={`${t("frames.edit")}: ${f.name}`} className="px-3" onClick={() => { setError(""); setForm(f); }} />
          {!canvas && <Button icon={Trash2} aria-label={`${t("frames.remove")}: ${f.name}`} className="px-3 text-danger" onClick={() => { setError(""); act("frame.remove", { frame_id: f.id }).catch((e) => setError(e.message)); }} />}</div></Row>;
    })}</div>
    <p role="alert" className="text-sm text-danger empty:hidden">{error}</p>
    <Button primary icon={Plus} className="w-full" onClick={() => { setError(""); setForm("new"); }}>{t("frames.add")}</Button>
  </Sheet>;
}
