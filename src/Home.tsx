import { ArrowRight, Calculator, Frame as FrameIcon, History, type LucideIcon, Spool, Store, TrendingUp, TriangleAlert } from "lucide-react";
import { day, eventText, isLow, onFrame, type Skein, type Stage, today, useApp, type Yarn, zl } from "./api";
import { type Key, t } from "./i18n";
import { eventIcon, kindIcon, stageIcon } from "./icons";
import { sample } from "./sample";
import { Card, IconTile, Money, Muted, Row, Title } from "./ui";

const Swatch = ({ yarn }: { yarn: Yarn }) => <span title={yarn.color} className="size-5 shrink-0 rounded-md border border-white/30" style={{ background: yarn.hex }} />;

const tile = "group flex min-h-44 flex-col gap-4 bg-accent p-6 text-on-accent";
const TileHead = ({ label }: { label: string }) => <div className="flex items-center gap-2 font-semibold"><FrameIcon aria-hidden className="size-5" /><span className="min-w-0 flex-1 truncate">{label}</span><ArrowRight aria-hidden className="size-6 transition group-hover:translate-x-1" /></div>;
const grams = (n: number) => t("home.g", { n: n.toLocaleString("ru") });

type Step = { label: Key; icon: LucideIcon; n: number; sum?: number; cost?: boolean; earned?: boolean };

export function Home() {
  const { s } = useApp();
  const active = s.canvases.filter(onFrame), low = s.yarns.filter((y) => isLow(y, s.skeins));
  const sold = s.rugs.filter((r) => r.stage === "sold").sort((a, b) => b.sold_on!.localeCompare(a.sold_on!));
  const month = sold.filter((r) => r.sold_on!.startsWith(today().slice(0, 7)));
  const sum = (list: Skein[]) => ({ g: list.reduce((a, k) => a + k.weight_g, 0), n: list.length });
  const shelf = sum(s.skeins.filter((k) => k.state === "shelf")), work = sum(s.skeins.filter((k) => k.state === "rug"));
  const stock = s.yarns.map((y) => { const mine = s.skeins.filter((k) => k.yarn_id === y.id); return { y, shelf: sum(mine.filter((k) => k.state === "shelf")), work: sum(mine.filter((k) => k.state === "rug")) }; })
    .filter((x) => x.shelf.n || x.work.n).sort((a, b) => b.shelf.n - a.shelf.n || b.shelf.g - a.shelf.g);
  const max = stock[0]?.shelf.n || 1;
  const listed = s.rugs.filter((r) => r.stage === "ready" && r.listed), unglued = sold.filter((r) => !r.has_backing);
  const count = (...stages: Stage[]) => s.rugs.filter((r) => stages.includes(r.stage)).length;
  const path: Step[] = [
    { label: "home.tufting", icon: stageIcon.tufting, n: count("tufting", "tufted"), sum: sample.onCanvasCost, cost: true },
    { label: "home.wait_shear", icon: stageIcon.wait_shear, n: count("wait_shear") },
    { label: "home.shearing", icon: stageIcon.shearing, n: count("shearing") },
    { label: "home.ready", icon: stageIcon.ready, n: count("ready") - listed.length, sum: sample.inStockSum },
    { label: "home.forSale", icon: stageIcon.listed, n: listed.length, sum: listed.reduce((a, r) => a + r.list_price!, 0) },
    { label: "home.soldAll", icon: stageIcon.sold, n: sold.length, sum: sold.reduce((a, r) => a + r.sold_price!, 0), earned: true },
  ];
  return <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-1 overflow-hidden rounded-3xl lg:col-span-2">
      {!active.length && <a href="#frame" className={tile}><TileHead label={t("home.frame")} /><div className="mt-auto text-4xl font-bold tracking-tight">{t("home.free")}</div></a>}
      {active.map((c) => <a key={c.id} href={`#frame/${c.frame_id}`} className={tile}>
        <TileHead label={s.frames.find((f) => f.id === c.frame_id)!.name} />
        <div className="mt-auto flex items-end justify-between gap-3"><div className="text-4xl font-bold tracking-tight">{t("home.canvas", { n: c.number })}</div>{c.mockup && <img src={`/api/files/${c.mockup}`} alt={t("mockup.title")} className="size-20 rounded-xl object-cover" />}</div>
        <div className="flex flex-wrap gap-2">{s.rugs.filter((r) => r.canvas_id === c.id).map((r) => {
          const kit = s.yarns.filter((y) => s.skeins.some((k) => k.rug_id === r.id && k.yarn_id === y.id));
          return <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-on-accent px-3 py-2 text-ink"><span className="font-semibold">{r.name}</span><span className="text-sm text-muted">{t(`stage.${r.stage}` as Key)}</span>{kit.map((y) => <Swatch key={y.id} yarn={y} />)}</div>;
        })}</div></a>)}
    </div>
    <Card className="flex flex-col justify-between gap-6"><Title icon={TrendingUp} tone="good">{t("home.month")}</Title>
      <div><Money gr={month.reduce((a, r) => a + r.sold_price!, 0)} className={`text-5xl ${month.length ? "text-good" : "text-muted"}`} /><Muted>{t("home.monthCount", { n: month.length })}</Muted></div></Card>

    {unglued.length > 0 && <a href="#stock/sold" className="flex items-center gap-4 rounded-3xl border border-accent bg-accent/10 p-5 lg:col-span-3"><TriangleAlert aria-hidden className="size-7 shrink-0 text-accent" /><div className="flex-1"><div className="text-lg font-bold text-accent">{t("back.todo")}</div><div>{unglued.map((r) => r.name).join(", ")}</div></div><ArrowRight aria-hidden className="size-5 shrink-0 text-accent" /></a>}

    <section aria-label={t("stock.rugs")} className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-3 lg:col-span-3 xl:grid-cols-6">{path.map((p) =>
      <div key={p.label} className="bg-surface p-5"><div className="flex items-center gap-2 text-sm text-muted"><p.icon aria-hidden className={`size-4 shrink-0 ${!p.n ? "" : p.earned ? "text-good" : "text-accent"}`} />{t(p.label)}</div>
        <div className={`mt-2 text-4xl font-bold tracking-tight ${p.n ? "" : "text-muted/60"}`}>{p.n}</div>
        {p.sum !== undefined && <div className="mt-2 text-xs text-muted">{t(p.cost ? "home.costOf" : "home.sumOf")}<div className={`text-base font-semibold ${p.earned && p.sum ? "text-good" : "text-ink"}`}>{zl(p.sum)}</div></div>}</div>)}</section>

    <Card className="lg:col-span-2"><Title icon={Calculator}>{t("home.cost")}</Title>
      <table className="mt-3 w-full text-[13px] sm:text-sm"><thead><tr className="text-right align-bottom text-xs text-muted"><th className="text-left font-normal">{t("f.material")}</th>{(["home.costUnit", "home.costCanvas"] as Key[]).map((k) => <th key={k} className="pb-2 pl-2 font-normal">{t(k)}</th>)}</tr></thead>
        <tbody>{sample.cost.map((c) => { const Icon = kindIcon[c.kind]; return <tr key={c.kind} className="border-t border-line text-right"><th className="py-2.5 text-left font-medium"><span className="flex items-center gap-2.5"><Icon aria-hidden className="hidden size-4 shrink-0 text-muted sm:block" />{t(`kind.${c.kind}` as Key)}</span></th>
          <td className="whitespace-nowrap pl-2 text-muted">{zl(c.unit)}</td><td className="whitespace-nowrap pl-2 font-semibold">{zl(c.canvas)}</td></tr>; })}</tbody>
        <tfoot><tr className="border-t-2 border-line text-right"><th className="pt-3 text-left text-base font-bold">{t("home.costTotal")}</th><td /><td className="whitespace-nowrap pl-2 pt-3 text-base font-bold text-accent sm:text-lg">{zl(sample.cost.reduce((x, c) => x + c.canvas, 0))}</td></tr></tfoot></table></Card>
    <div className="flex flex-col gap-4">
      <Card><Title icon={Spool}>{t("home.yarnPrice")}</Title>
        <div className="mt-4">{s.yarn_price_100g === null ? <div className="text-4xl font-bold text-muted/60">—</div> : <Money gr={s.yarn_price_100g} className="text-4xl" />}<Muted>{t("home.per100")}</Muted></div></Card>
      <Card className="flex-1"><Title icon={TriangleAlert} tone={low.length ? "accent" : undefined}>{t("home.low")}</Title>{low.length ? low.map((y) => <Row key={y.id}><Swatch yarn={y} /><span className="font-medium">{y.color}</span><span className="text-sm text-muted">{y.model}</span></Row>) : <div className="mt-2"><Muted>{t("home.lowNone")}</Muted></div>}</Card></div>

    <Card className="lg:col-span-3"><Title icon={Spool}>{t("home.yarn")}</Title>
      <div className="mt-4 grid grid-cols-2 gap-3">{([["home.inStock", shelf], ["home.inWork", work]] as const).map(([k, v]) => <div key={k} className="rounded-2xl bg-raised p-4"><Muted>{t(k)}</Muted>
        <div className={`text-2xl font-bold sm:text-3xl ${v.n ? "" : "text-muted/60"}`}>{t("home.pcs", { n: v.n })}</div><div className="text-sm text-muted">{grams(v.g)}</div></div>)}</div>
      <ul className="mt-5 space-y-3">{stock.slice(0, 8).map(({ y, shelf, work }) => <li key={y.id} className="grid grid-cols-[minmax(0,5.5rem)_1fr_auto] items-center gap-x-3 text-sm sm:grid-cols-[minmax(0,8rem)_1fr_auto]">
        <span className="truncate" title={`${y.color}, ${y.model}`}>{y.color}</span>
        <span className="h-4">{shelf.n > 0 && <span className="block h-full rounded-r border border-white/30" style={{ width: `${Math.max(1, (shelf.n / max) * 100)}%`, background: y.hex }} />}</span>
        <span className="w-28 text-right"><b className="text-base font-bold">{t("home.pcs", { n: shelf.n })}</b> <span className="text-xs text-muted">· {grams(shelf.g)}</span></span>
        {work.n > 0 && <span className="col-start-2 col-end-4 text-right text-xs text-accent">{t("home.workLine", { g: work.g, n: work.n })}</span>}</li>)}</ul>
      {stock.length > 8 && <div className="mt-3"><Muted>{t("home.rest", { n: stock.length - 8 })}</Muted></div>}</Card>

    <Card className="lg:col-span-2"><Title icon={History}>{t("home.recent")}</Title>{!s.events.length && <Muted>{t("empty")}</Muted>}
      {s.events.filter((e) => !e.undone && e.type !== "undo").slice(0, 5).map((e) => <Row key={e.seq}><IconTile icon={eventIcon(e.type)} /><div className="min-w-0 flex-1 font-medium">{eventText(e)}<div className="text-xs font-normal text-muted">{e.user} · {new Date(e.at).toLocaleString("ru", { dateStyle: "short", timeStyle: "short" })}</div></div></Row>)}</Card>
    <Card><Title icon={Store}>{t("home.sold")}</Title>{sold.length ? sold.slice(0, 5).map((r) => <Row key={r.id}><div className="flex-1 font-medium">{r.name}<div className="text-xs font-normal text-muted">{day(r.sold_on!)}</div></div><span className="font-bold text-good">{zl(r.sold_price!)}</span></Row>) : <div className="mt-2"><Muted>{t("empty")}</Muted></div>}</Card>
  </div>;
}
