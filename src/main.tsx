import { Frame as FrameIcon, History, House, Menu, Plus, ShoppingCart, Undo2, UserRound, Warehouse } from "lucide-react";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { AppContext, eventText, request, type State, useApp } from "./api";
import { Buy } from "./Buy";
import { Frame } from "./Frame";
import { Home } from "./Home";
import { t } from "./i18n";
import { eventIcon } from "./icons";
import { Stock } from "./Stock";
import "./style.css";
import { Button, Card, IconTile, Muted, Row, Title } from "./ui";

const pages = { home: House, stock: Warehouse, frame: FrameIcon, buy: ShoppingCart, more: Menu };
type Page = keyof typeof pages;
const fromHash = (): Page => (Object.hasOwn(pages, location.hash.slice(1).split("/")[0]) ? (location.hash.slice(1).split("/")[0] as Page) : "home");

function More({ name, change }: { name: string; change: () => void }) {
  const { s, act } = useApp();
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const last = s.events.find((e) => e.can_undo && !e.undone);
  return <div className="space-y-4">
    <Card className="flex items-center justify-between"><div><Muted>{t("more.user")}</Muted>{name}</div><Button icon={UserRound} onClick={change}>{t("who.change")}</Button></Card>
    <Card><Title icon={History}>{t("more.history")}</Title>
      {last && <Button icon={Undo2} className="my-3" disabled={busy} onClick={() => { setBusy(true); setError(""); act("undo", { seq: last.seq }).catch((e) => setError(e.message)).finally(() => setBusy(false)); }}>{t("more.undo")}</Button>}
      <p role="alert" className="text-sm text-danger">{error}</p>{!s.events.length && <Muted>{t("empty")}</Muted>}
      {s.events.map((e) => <Row key={e.seq}><IconTile icon={eventIcon(e.type)} /><div className={`font-medium ${e.undone ? "text-muted line-through" : ""}`}>{eventText(e)}<Muted>{e.user} · {new Date(e.at).toLocaleString("ru", { dateStyle: "short", timeStyle: "short" })}{e.undone ? ` · ${t("more.undone")}` : ""}</Muted></div></Row>)}</Card>
  </div>;
}

function Who({ s, pick, setS }: { s: State; pick: (id: string) => void; setS: (s: State) => void }) {
  const [error, setError] = useState("");
  return <main className="mx-auto max-w-md space-y-3 p-5 pt-16"><h1 className="text-2xl font-semibold">{t("who.title")}</h1><Muted>{t("who.hint")}</Muted>
    {s.users.map((u) => <Button key={u.id} icon={UserRound} className="w-full" onClick={() => pick(u.id)}>{u.name}</Button>)}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get("name")).trim(); request("users", { name }).then((n) => { setS(n); pick(n.users.find((u) => u.name === name)!.id); }).catch((x) => setError(x.message)); }}>
      <input name="name" required maxLength={60} aria-label={t("who.new")} placeholder={t("who.new")} className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3" /><Button primary icon={Plus} type="submit">{t("add")}</Button></form>
    <p role="alert" className="text-sm text-danger">{error}</p></main>;
}

function Root() {
  const [s, setS] = useState<State | null>(null), [error, setError] = useState(""), [user, setUser] = useState(localStorage.getItem("user") ?? ""), [page, setPage] = useState(fromHash);
  const load = () => request("state").then((n) => { setS(n); setError(""); }).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const hash = () => { setPage(fromHash()); window.scrollTo(0, 0); }, visible = () => { if (!document.hidden) load(); };
    addEventListener("hashchange", hash); document.addEventListener("visibilitychange", visible);
    return () => { removeEventListener("hashchange", hash); document.removeEventListener("visibilitychange", visible); };
  }, []);
  if (!s) return <main className="p-10 text-center">{error ? <><p role="alert">{error}</p><Button className="mt-3" onClick={load}>{t("retry")}</Button></> : t("loading")}</main>;
  const me = s.users.find((u) => u.id === user);
  const pick = (id: string) => { localStorage.setItem("user", id); setUser(id); };
  if (!me) return <Who s={s} setS={setS} pick={pick} />;
  const act = async (type: string, body: object) => setS(await request(`act/${type}`, body, me.id));
  const upload = async (path: string, file: Blob) => setS(await request(path, file, me.id));
  return <AppContext value={{ s, act, upload }}><div className="md:flex">
    <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-4">
      <div className="hidden p-3 text-xl font-semibold md:block">{t("app.name")}</div>
      {(Object.keys(pages) as Page[]).map((k) => { const Icon = pages[k]; return <a key={k} href={`#${k}`} aria-current={page === k ? "page" : undefined} className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs text-muted aria-[current=page]:font-medium aria-[current=page]:text-accent md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-base md:aria-[current=page]:bg-accent/12"><span className={`grid h-7 w-12 place-items-center rounded-full md:h-auto md:w-auto ${page === k ? "bg-accent text-on-accent md:bg-transparent md:text-accent" : ""}`}><Icon className="size-5" /></span>{t(`nav.${k}`)}</a>; })}
    </nav>
    <main className="mx-auto w-full max-w-6xl p-4 pb-28 md:p-8"><h1 className="mb-5 text-3xl font-bold">{t(`nav.${page}`)}</h1>
      {page === "home" ? <Home /> : page === "stock" ? <Stock /> : page === "frame" ? <Frame /> : page === "buy" ? <Buy /> : <More name={me.name} change={() => { localStorage.removeItem("user"); setUser(""); }} />}</main>
  </div></AppContext>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Root /></StrictMode>);
