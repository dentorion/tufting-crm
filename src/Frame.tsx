import { CircleOff, FlipHorizontal2, Frame as FrameIcon, Image as ImageIcon, ImageUp, PackageCheck, PackageOpen, PaintBucket, Plus, RotateCcw, Scale, Scissors, Spool, Trash2, TriangleAlert, Unlink, Warehouse } from "lucide-react";
import { useState } from "react";
import { Frames } from "./Frames";
import { type Canvas, day, type Frame as FrameRow, num, onFrame, qty, type Rug, shrinkImage, today, useApp } from "./api";
import { t } from "./i18n";
import { Button, Cabinet, Card, Chips, Choice, Field, Muted, Note, Select, Sheet, SkeinIcon } from "./ui";

function TakeSheet({ rug, onClose }: { rug: Rug; onClose: () => void }) {
  const { s, act } = useApp();
  const [picked, setPicked] = useState(new Set<string>());
  const grams = s.skeins.filter((k) => picked.has(k.id)).reduce((a, k) => a + k.weight_g, 0);
  return <Sheet icon={Spool} title={`${t("frame.take")}: ${rug.name}`} submit={t("frame.take")} onClose={onClose} onSubmit={() => act("skein.take", { rug_id: rug.id, skein_ids: [...picked] })}>
    {s.skeins.some((k) => k.state === "shelf") ? <Cabinet yarns={s.yarns} skeins={s.skeins} picked={picked} onPick={setPicked} /> : <Muted>{t("frame.noYarn")}</Muted>}
    <p aria-live="polite" className="flex items-center gap-2 rounded-xl bg-raised p-3.5 font-semibold"><PackageOpen aria-hidden className="size-[18px] text-accent" />{t("frame.taken", { n: picked.size, g: grams })}</p>
  </Sheet>;
}

type Result = "untouched" | "used" | "left";
function ReturnSheet({ rug, onClose }: { rug: Rug; onClose: () => void }) {
  const { s, act } = useApp();
  const [res, setRes] = useState<Record<string, Result | undefined>>({}), [w, setW] = useState<Record<string, string>>({}), [to, setTo] = useState<Record<string, string>>({});
  const others = s.rugs.filter((r) => r.canvas_id === rug.canvas_id && r.id !== rug.id && r.stage === "tufting");
  return <Sheet icon={RotateCcw} title={`${t("frame.return")}: ${rug.name}`} submit={t("frame.return")} onClose={onClose} onSubmit={() => act("skein.return", {
    rug_id: rug.id, items: Object.entries(res).filter(([, r]) => r).map(([id, r]) => ({ skein_id: id, result: r, weight_g: num(w[id] ?? ""), to_rug_id: to[id] || null })),
  })}>
    <Note>{t("ret.hint")}</Note>
    {s.skeins.filter((k) => k.rug_id === rug.id).map((k) => {
      const y = s.yarns.find((x) => x.id === k.yarn_id)!, r = res[k.id];
      return <div key={k.id} role="group" aria-label={`${y.color}, ${k.weight_g} г`} className="rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center gap-3"><SkeinIcon hex={y.hex} part={k.weight_g / k.full_g} /><div>{y.color}, {y.model}<Muted>{k.weight_g === k.full_g ? `${t("ret.new")}, ${k.weight_g} г` : t("ret.was", { g: k.weight_g })}</Muted></div></div>
        <div className="mt-3"><Choice<Result> label={`${y.color}, ${k.weight_g}`} value={r} onChange={(x) => setRes({ ...res, [k.id]: r === x ? undefined : x })} items={[["untouched", t("ret.untouched"), PackageCheck], ["used", t("ret.used"), CircleOff], ["left", t("ret.left"), Scale]]} /></div>
        {r === "left" && <div className="mt-3"><Field label={t("yarn.weight")} icon={Scale} inputMode="numeric" autoFocus value={w[k.id] ?? ""} onChange={(e) => setW({ ...w, [k.id]: e.target.value })} /></div>}
        {(r === "left" || r === "untouched") && others.length > 0 && <div className="mt-3"><Select label={t("ret.to")} icon={Warehouse} value={to[k.id] ?? ""} onChange={(e) => setTo({ ...to, [k.id]: e.target.value })}><option value="">{t("ret.shelf")}</option>{others.map((o) => <option key={o.id} value={o.id}>{t("ret.toRug", { n: o.name })}</option>)}</Select></div>}
      </div>;
    })}
  </Sheet>;
}

function StretchSheet({ frame, onClose }: { frame: FrameRow; onClose: (frameId?: string) => void }) {
  const { s, act } = useApp();
  const free = s.frames.filter((f) => !f.removed && !s.canvases.some((c) => c.frame_id === f.id && onFrame(c)));
  const [id, setId] = useState(frame.id), f = free.find((x) => x.id === id) ?? frame;
  return <Sheet icon={FrameIcon} title={t("frame.stretch")} submit={t("frame.stretch")} onClose={() => onClose(id)} onSubmit={(v) => act("canvas.stretch", { frame_id: id, number: num(v.number), date: v.date, material_id: v.material })}>
    <Select label={t("frames.which")} icon={FrameIcon} value={id} onChange={(e) => setId(e.target.value)}>{free.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
    <div className="grid grid-cols-2 gap-3"><Field label={t("frame.number")} name="number" inputMode="numeric" defaultValue={(s.canvases[0]?.number ?? 0) + 1} /><Field label={t("f.date")} name="date" type="date" defaultValue={today()} /></div>
    <Select label={t("f.material")} name="material">{s.materials.filter((m) => m.kind === "canvas" && m.qty > 0).map((m) => <option key={m.id} value={m.id}>{m.name}, {qty(m.kind, m.qty)}</option>)}</Select>
    <Note>{t("frame.willUse", { q: qty("canvas", f.width_cm * f.length_cm) })} ({f.width_cm} × {f.length_cm} см)</Note>
  </Sheet>;
}

/** Макет текущего полотна: миниатюра, просмотр, загрузка. */
function Mockup({ c }: { c: Canvas }) {
  const { act, upload } = useApp();
  const [view, setView] = useState(false), [front, setFront] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const src = c.mockup && `/api/files/${c.mockup}`;
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError("");
    try { await upload(`canvases/${c.id}/mockup`, await shrinkImage(file)); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return <div className="sm:w-56">
    {src && <button type="button" aria-label={t("mockup.open", { n: c.number })} onClick={() => { setFront(false); setView(true); }} className="mb-2 block w-full overflow-hidden rounded-2xl border border-line bg-raised"><img src={src} alt="" className="h-44 w-full object-contain" /></button>}
    <label className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border bg-raised px-4 text-center font-semibold hover:border-muted has-focus-visible:outline-2 has-focus-visible:outline-accent ${src ? "border-line" : "border-dashed border-muted sm:min-h-24"}`}>
      <ImageUp aria-hidden className="size-5 shrink-0" />{t(busy ? "mockup.busy" : src ? "mockup.replace" : "mockup.upload")}
      <input type="file" accept="image/jpeg,image/png" className="sr-only" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
    <p role="alert" className="mt-1 text-sm text-danger empty:hidden">{error}</p>
    {view && src && <Sheet icon={ImageIcon} title={`${t("mockup.title")}: ${t("home.canvas", { n: c.number })}`} onClose={() => setView(false)}>
      <img src={src} alt={t("mockup.title")} className={`max-h-[60dvh] w-full rounded-xl object-contain ${front ? "-scale-x-100" : ""}`} />
      <p aria-live="polite" className="text-center text-sm text-muted">{t(front ? "mockup.asFront" : "mockup.asCanvas")}</p>
      <div className="grid grid-cols-2 gap-3"><Button icon={FlipHorizontal2} aria-pressed={front} className="aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent" onClick={() => setFront(!front)}>{t("mockup.original")}</Button>
      <Button icon={Trash2} className="text-danger" onClick={() => act("canvas.mockup_remove", { canvas_id: c.id }).then(() => setView(false), (e) => { setView(false); setError(e.message); })}>{t("mockup.remove")}</Button></div></Sheet>}
  </div>;
}

export function Frame() {
  const { s } = useApp();
  const [picked, setPicked] = useState(location.hash.split("/")[1] ?? ""), [open, setOpen] = useState<"" | "frames" | "stretch">("");
  const frames = s.frames.filter((f) => !f.removed);
  const canvasOf = (f: FrameRow) => s.canvases.find((c) => c.frame_id === f.id && onFrame(c));
  // Пока раму не выбрали, показываем ту, на которой идёт работа.
  const frame = frames.find((f) => f.id === picked) ?? frames.find(canvasOf) ?? frames[0];
  const canvas = frame && canvasOf(frame);
  const blocked = !frame ? t("frames.none") : !s.materials.some((m) => m.kind === "canvas" && m.qty > 0) ? t("frame.noCanvas") : "";
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Button icon={FrameIcon} className="shrink-0 whitespace-nowrap" onClick={() => setOpen("frames")}>{t("frames.title")} · {frames.length}</Button>
      {frames.length > 1 && <Chips value={frame.id} onChange={setPicked} items={frames.map((f) => { const c = canvasOf(f); return [f.id, c ? `${f.name} · №${c.number}` : f.name]; })} />}
    </div>
    {canvas ? <CanvasWork key={canvas.id} c={canvas} frame={frame} /> : <Card className="text-center">
      <h2 className="text-lg font-semibold">{frame ? `${frame.name}: ${t("frames.free")}` : t("frame.empty")}</h2>
      {frame && <Muted>{t("frames.size", { w: frame.width_cm, l: frame.length_cm, ww: frame.work_w_cm, wl: frame.work_l_cm })}</Muted>}
      {blocked ? <div className="mt-2"><Muted>{blocked}</Muted></div> : <Button primary icon={FrameIcon} className="mt-4" onClick={() => setOpen("stretch")}>{t("frame.stretch")}</Button>}</Card>}
    {open === "frames" && <Frames onClose={() => setOpen("")} />}
    {open === "stretch" && frame && <StretchSheet frame={frame} onClose={(id) => { if (id) setPicked(id); setOpen(""); }} />}
  </div>;
}

function CanvasWork({ c, frame }: { c: Canvas; frame: FrameRow }) {
  const { s, act } = useApp();
  const [open, setOpen] = useState<{ kind: "rug" | "glue" | "cut" | "tear" } | { kind: "take" | "return"; rug: Rug } | null>(null), [error, setError] = useState("");
  const close = () => setOpen(null);
  const stock = (k: string) => s.materials.filter((m) => m.kind === k && m.qty > 0);
  const options = (k: string) => stock(k).map((m) => <option key={m.id} value={m.id}>{m.name}, {qty(m.kind, m.qty)}</option>);
  const rugs = s.rugs.filter((r) => r.canvas_id === c.id), allTufted = rugs.length > 0 && rugs.every((r) => r.stage === "tufted");
  return <div className="space-y-4">
    <Card className="flex flex-col justify-between gap-4 sm:flex-row"><div><h2 className="text-xl font-semibold">{t("home.canvas", { n: c.number })}</h2><Muted>{frame.name} · {t("frame.date", { d: day(c.stretched_on) })}</Muted><Muted>{t("frame.work", { w: c.work_w_cm, l: c.work_l_cm })}</Muted></div><Mockup c={c} /></Card>
    <p role="alert" className="text-sm text-danger empty:hidden">{error}</p>
    <div className="grid gap-4 lg:grid-cols-2">{rugs.map((r) => {
      const kit = s.skeins.filter((k) => k.rug_id === r.id);
      return <Card key={r.id}><div className="flex items-start justify-between gap-2"><div><h3 className="text-lg font-semibold">{r.name}</h3><Muted>{r.width_cm} × {r.length_cm} см</Muted></div><span className="rounded-lg bg-raised px-2 py-1 text-sm">{t(r.stage === "tufting" ? "stage.tufting" : "stage.tufted")}</span></div>
        {r.yarn_g > 0 && <Muted>{t("frame.used", { g: r.yarn_g })}</Muted>}
        {r.stage === "tufting" && <>
          <div className="mt-3 flex flex-wrap gap-1.5">{kit.map((k) => <SkeinIcon key={k.id} hex={s.yarns.find((y) => y.id === k.yarn_id)!.hex} part={k.weight_g / k.full_g} label={`${k.weight_g}`} />)}</div>
          <div className="mt-2 text-sm">{kit.length ? t("frame.kit", { n: kit.length, g: kit.reduce((a, k) => a + k.weight_g, 0) }) : t("frame.noKit")}</div>
          <div className="mt-3 flex flex-wrap gap-2"><Button icon={Spool} primary={!kit.length && !r.yarn_g} onClick={() => setOpen({ kind: "take", rug: r })}>{t("frame.take")}</Button>
            {kit.length > 0 && <Button primary icon={RotateCcw} onClick={() => setOpen({ kind: "return", rug: r })}>{t("frame.return")}</Button>}
            {!kit.length && r.yarn_g > 0 && <Button primary icon={PackageCheck} onClick={() => { setError(""); act("rug.tufted", { rug_id: r.id }).catch((e) => setError(e.message)); }}>{t("frame.tufted")}</Button>}</div></>}
      </Card>;
    })}</div>
    <div className="flex flex-wrap gap-2">
      {c.stage === "tufting" && <Button icon={Plus} primary={!rugs.length} onClick={() => setOpen({ kind: "rug" })}>{t("frame.addRug")}</Button>}
      {allTufted && <Button icon={PaintBucket} primary={c.stage === "tufting"} onClick={() => setOpen({ kind: "glue" })}>{t("frame.glue")}</Button>}
      {c.stage === "glued" && allTufted && <Button primary icon={Scissors} onClick={() => setOpen({ kind: "cut" })}>{t("frame.cut")}</Button>}
      <Button icon={Unlink} className="text-danger" onClick={() => setOpen({ kind: "tear" })}>{t("frame.tear")}</Button>
    </div>
    {open?.kind === "tear" && <Sheet danger icon={Unlink} submitIcon={Trash2} title={t("frame.tear")} submit={t("frame.tearSubmit")} onClose={close} onSubmit={() => act("canvas.tear", { canvas_id: c.id })}><Note danger icon={TriangleAlert}>{t("frame.tearHint", { n: rugs.length })}</Note></Sheet>}
    {open?.kind === "rug" && <Sheet icon={Plus} submitIcon={Plus} title={t("frame.addRug")} submit={t("add")} onClose={close} onSubmit={(f) => act("rug.add", { canvas_id: c.id, name: f.name, width_cm: num(f.width), length_cm: num(f.length) })}><Field label={t("f.name")} name="name" /><div className="grid grid-cols-2 gap-3"><Field label={t("f.width")} name="width" inputMode="numeric" /><Field label={t("f.length")} name="length" inputMode="numeric" /></div></Sheet>}
    {open?.kind === "glue" && <Sheet icon={PaintBucket} title={t("frame.glue")} onClose={close} onSubmit={(f) => act("canvas.glue", { canvas_id: c.id, material_id: f.material, ml: num(f.l, 1000) })}>{stock("glue").length ? <><Select label={t("f.material")} name="material">{options("glue")}</Select><Field label={t("frame.glueLiters")} name="l" inputMode="decimal" placeholder="0,5" /></> : <Muted>{t("frame.noGlue")}</Muted>}</Sheet>}
    {open?.kind === "cut" && <Sheet icon={Scissors} submitIcon={Scissors} title={t("frame.cut")} submit={t("frame.cut")} onClose={close} onSubmit={() => act("canvas.cut", { canvas_id: c.id })}><Note>{t("frame.cutHint")}</Note></Sheet>}
    {open?.kind === "take" && <TakeSheet rug={open.rug} onClose={close} />}
    {open?.kind === "return" && <ReturnSheet rug={open.rug} onClose={close} />}
  </div>;
}
