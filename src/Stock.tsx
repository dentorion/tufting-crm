import { BadgeCheck, Check, Clock, Grid2x2, PackageOpen, Plus, Scale, Scissors, Store, Undo2 } from "lucide-react";
import { useState } from "react";
import { day, type Kind, num, qty, type Rug, type Skein, type Stage, today, useApp, zl } from "./api";
import { type Key, t } from "./i18n";
import { kindIcon, stageIcon } from "./icons";
import { Button, Cabinet, Card, Chips, Choice, Field, IconTile, Muted, Note, Row, Select, Sheet, Thumb } from "./ui";

type Mat = "yarn" | "glue" | "cloth" | "tool";
const groups: Record<Exclude<Mat, "yarn">, Kind[]> = { glue: ["glue", "spray", "stick"], cloth: ["canvas", "backing"], tool: ["tool"] };
// «В продаже» — тот же готовый ковёр, но с отметкой listed.
type View = Exclude<Stage, "tufting" | "tufted" | "scrapped"> | "listed";
const views: View[] = ["wait_shear", "shearing", "ready", "listed", "sold"];
const viewOf = (r: Rug) => (r.stage === "ready" && r.listed ? "listed" : r.stage);

/** Конец стрижки (с вопросом про ткань) или приклейка ткани позже. */
function BackingSheet({ rug, onClose }: { rug: Rug; onClose: () => void }) {
  const { s, act } = useApp();
  const finishing = rug.stage === "shearing";
  const of = (k: Kind) => s.materials.filter((m) => m.kind === k && m.qty > 0);
  const [glued, setGlued] = useState<boolean | null>(finishing ? null : true);
  const [scrap, setScrap] = useState(false), [spray, setSpray] = useState(of("spray")[0]?.id ?? ""), [stick, setStick] = useState(of("stick")[0]?.id ?? "");
  const options = (k: Kind) => of(k).map((m) => <option key={m.id} value={m.id}>{m.name}, {qty(k, m.qty)}</option>);
  return <Sheet icon={finishing ? Scissors : Grid2x2} title={`${t(finishing ? "rug.finish" : "back.glue")}: ${rug.name}`} onClose={onClose} onSubmit={(f) => act(finishing ? "rug.finish" : "rug.back", {
    rug_id: rug.id, has_backing: glued, scrap, backing_id: f.backing, backing_w: num(f.width ?? ""), backing_l: num(f.length ?? ""),
    spray_id: spray || null, spray_qty: num(f.spray_qty ?? "", 100), stick_id: stick || null, stick_qty: num(f.stick_qty ?? ""),
  })}>
    {finishing && <div role="group" aria-label={t("back.question")}><div className="mb-2 font-medium">{t("back.question")}</div><Choice label={t("back.question")} value={glued ?? undefined} onChange={setGlued} items={[[true, t("back.now"), Check], [false, t("back.later"), Clock]]} /></div>}
    {glued === false && <Note>{t("back.laterHint")}</Note>}
    {glued && <>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-accent" checked={scrap} onChange={(e) => setScrap(e.target.checked)} />{t("rug.scrap")}</label>
      {!scrap && <><Select required label={t("rug.backing")} name="backing">{options("backing")}</Select>
        <div className="grid grid-cols-2 gap-3"><Field label={t("f.width")} name="width" inputMode="numeric" defaultValue={rug.width_cm} /><Field label={t("f.length")} name="length" inputMode="numeric" defaultValue={rug.length_cm} /></div></>}
      <Select label={t("rug.spray")} icon={kindIcon.spray} value={spray} onChange={(e) => setSpray(e.target.value)}>{options("spray")}<option value="">{t("rug.notUsed")}</option></Select>
      {spray && <Field label={t("rug.sprayQty")} name="spray_qty" inputMode="decimal" placeholder="0,5" />}
      <Select label={t("rug.stick")} icon={kindIcon.stick} value={stick} onChange={(e) => setStick(e.target.value)}>{options("stick")}<option value="">{t("rug.notUsed")}</option></Select>
      {stick && <Field label={t("rug.stickQty")} name="stick_qty" inputMode="numeric" />}
    </>}
  </Sheet>;
}

export function Stock() {
  const { s, act } = useApp();
  const [tab, setTab] = useState<"materials" | "rugs">(location.hash === "#stock/sold" ? "rugs" : "materials"), [mat, setMat] = useState<Mat>("yarn"), [view, setView] = useState<View>(location.hash === "#stock/sold" ? "sold" : "wait_shear");
  const [adjust, setAdjust] = useState<Skein | null>(null), [addOpen, setAddOpen] = useState(false), [backing, setBacking] = useState<Rug | null>(null), [listing, setListing] = useState<Rug | null>(null), [sell, setSell] = useState<Rug | null>(null);
  const [error, setError] = useState("");
  const rugs = s.rugs.filter((r) => viewOf(r) === view);
  const run = (type: string, r: Rug) => { setError(""); act(type, { rug_id: r.id }).catch((e) => setError(e.message)); };
  const list = mat === "yarn" ? [] : s.materials.filter((m) => groups[mat].includes(m.kind));
  return <div className="space-y-4">
    <div className="grid grid-cols-2 rounded-xl bg-surface p-1 md:max-w-sm">{(["materials", "rugs"] as const).map((k) =>
      <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)} className="min-h-10 rounded-lg text-muted aria-pressed:bg-paper aria-pressed:font-medium aria-pressed:text-ink">{t(`stock.${k}`)}</button>)}</div>
    {tab === "materials" ? <>
      <Chips value={mat} onChange={setMat} items={(["yarn", "glue", "cloth", "tool"] as Mat[]).map((k) => [k, t(`stock.${k}`), kindIcon[k === "cloth" ? "canvas" : k]])} />
      {mat === "yarn" ? <Card>{s.yarns.length ? <><Cabinet yarns={s.yarns} skeins={s.skeins} onOpen={setAdjust} /><Button icon={Plus} className="mt-5" onClick={() => setAddOpen(true)}>{t("yarn.addOpen")}</Button></> : <Muted>{t("empty")}</Muted>}</Card>
        : <Card>{!list.length && <Muted>{t("empty")}</Muted>}{list.map((m) => <Row key={m.id}><IconTile icon={kindIcon[m.kind]} /><div className="flex-1 font-medium">{m.name}<Muted>{t(`kind.${m.kind}` as Key)}</Muted></div><span className={`text-lg font-bold ${m.qty ? "" : "text-accent"}`}>{qty(m.kind, m.qty)}</span></Row>)}</Card>}
    </> : <>
      <Chips value={view} onChange={setView} items={views.map((k) => [k, `${t(`stage.${k}` as Key)} · ${s.rugs.filter((r) => viewOf(r) === k).length}`, stageIcon[k]])} />
      <p role="alert" className="text-sm text-danger empty:hidden">{error}</p>
      <Card>{!rugs.length && <Muted>{t("empty")}</Muted>}{rugs.map((r) => <div key={r.id} className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0 md:flex md:items-center md:gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-3"><Thumb rug={r} />
          <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 text-lg font-semibold">{r.name}{(r.stage === "ready" || r.stage === "sold") && !r.has_backing && <span className="rounded-md bg-accent/15 px-2 py-0.5 text-xs text-accent">{t("back.none")}</span>}</div>
            <Muted>{r.width_cm} × {r.length_cm} см · {t("rug.canvas", { n: s.canvases.find((c) => c.id === r.canvas_id)!.number })}</Muted><Muted>{t("rug.cost", { c: zl(r.cost) })}</Muted></div>
          {view === "listed" && <div className="whitespace-nowrap text-lg font-bold">{zl(r.list_price!)}</div>}
          {view === "sold" && <div className="whitespace-nowrap text-right text-lg font-bold text-good">{zl(r.sold_price!)}<Muted>{day(r.sold_on!)}</Muted></div>}</div>
        <div className="mt-3 flex flex-wrap gap-2 empty:hidden md:mt-0 md:justify-end">
          {view === "wait_shear" && <Button icon={Scissors} onClick={() => run("rug.shear", r)}>{t("rug.shear")}</Button>}
          {view === "shearing" && <Button icon={Check} onClick={() => setBacking(r)}>{t("rug.finish")}</Button>}
          {(r.stage === "ready" || r.stage === "sold") && !r.has_backing && <Button icon={Grid2x2} primary={r.stage === "sold"} onClick={() => setBacking(r)}>{t("back.glue")}</Button>}
          {view === "ready" && <Button icon={Store} onClick={() => setListing(r)}>{t("rug.list")}</Button>}
          {view === "listed" && <Button icon={Undo2} onClick={() => run("rug.unlist", r)}>{t("rug.unlist")}</Button>}
          {r.stage === "ready" && <Button icon={BadgeCheck} onClick={() => setSell(r)}>{t("rug.sell")}</Button>}
        </div></div>)}</Card>
    </>}
    {adjust && <Sheet icon={Scale} title={t("yarn.adjust")} onClose={() => setAdjust(null)} onSubmit={(f) => act("skein.adjust", { skein_id: adjust.id, weight_g: num(f.w) })}><Field label={t("yarn.weight")} name="w" inputMode="numeric" defaultValue={adjust.weight_g} /><Note>{t("yarn.adjustHint")}</Note></Sheet>}
    {addOpen && <Sheet icon={PackageOpen} submitIcon={Plus} title={t("yarn.addOpen")} submit={t("add")} onClose={() => setAddOpen(false)} onSubmit={(f) => act("yarn.add_open", { yarn_id: f.yarn, weight_g: num(f.w) })}><Note>{t("yarn.addOpenHint")}</Note>
      <Select label={t("yarn.which")} name="yarn">{s.yarns.map((y) => <option key={y.id} value={y.id}>{y.color}, {y.model}</option>)}</Select><Field label={t("yarn.weight")} name="w" inputMode="numeric" /></Sheet>}
    {backing && <BackingSheet rug={backing} onClose={() => setBacking(null)} />}
    {listing && <Sheet icon={Store} submitIcon={Store} title={`${t("rug.list")}: ${listing.name}`} submit={t("rug.list")} onClose={() => setListing(null)} onSubmit={(f) => act("rug.list", { rug_id: listing.id, price: num(f.price, 100) })}><Field label={t("rug.listPrice")} name="price" inputMode="decimal" defaultValue={listing.list_price === null ? "" : listing.list_price / 100} /></Sheet>}
    {sell && <Sheet icon={BadgeCheck} submitIcon={BadgeCheck} title={`${t("rug.sell")}: ${sell.name}`} submit={t("rug.sell")} onClose={() => setSell(null)} onSubmit={(f) => act("rug.sell", { rug_id: sell.id, price: num(f.price, 100), date: f.date })}><Field label={t("f.price")} name="price" inputMode="decimal" defaultValue={sell.listed ? sell.list_price! / 100 : ""} /><Field label={t("f.date")} name="date" type="date" defaultValue={today()} /></Sheet>}
  </div>;
}
