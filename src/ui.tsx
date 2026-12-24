import { Calendar, Check, ChevronDown, Coins, Cylinder, Droplet, Factory, Frame as FrameIcon, Grid2x2, Hash, Info, Link, type LucideIcon, MessageSquareText, MoveHorizontal, MoveVertical, Package, Palette, Ruler, Scale, Spool, SprayCan, Store, Tag, X } from "lucide-react";
import { type ButtonHTMLAttributes, createElement, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, useEffect, useRef, useState } from "react";
import { type Rug, type Skein, type Yarn, zl } from "./api";
import { t } from "./i18n";

export function Button({ primary, icon: Icon, className = "", children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; icon?: LucideIcon }) {
  return <button type="button" {...p} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 font-semibold transition active:scale-[.98] disabled:opacity-50 ${primary ? "bg-accent text-on-accent hover:bg-accent-soft" : "border border-line bg-raised hover:border-muted"} ${className}`}>{Icon && <Icon aria-hidden className="size-[18px] shrink-0" />}{children}</button>;
}
export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => <section className={`rounded-3xl border border-line bg-surface p-5 ${className}`}>{children}</section>;
export const Muted = ({ children }: { children: ReactNode }) => <div className="text-sm font-normal text-muted">{children}</div>;
export const IconTile = ({ icon: Icon, tone }: { icon: LucideIcon; tone?: "good" | "accent" }) =>
  <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone === "good" ? "bg-good/15 text-good" : tone === "accent" ? "bg-accent/15 text-accent" : "bg-raised text-muted"}`}><Icon className="size-[18px]" /></span>;
export const Title = ({ icon, tone, right, children }: { icon: LucideIcon; tone?: "good" | "accent"; right?: ReactNode; children: ReactNode }) =>
  <div className="flex items-center gap-3"><IconTile icon={icon} tone={tone} /><h2 className="flex-1 text-lg font-semibold leading-tight">{children}</h2>{right}</div>;
/** Крупная сумма: число главное, валюта мельче. */
export const Money = ({ gr, className = "" }: { gr: number; className?: string }) => {
  const [, amount, unit] = /^(.*?)(\D*)$/.exec(zl(gr))!;
  return <div className={`whitespace-nowrap font-bold tracking-tight ${className}`}>{amount}<span className="text-[0.5em] font-semibold">{unit}</span></div>;
};
export const Row = ({ children }: { children: ReactNode }) => <div className="flex items-center gap-3 border-b border-line py-3 last:border-0">{children}</div>;

// Иконка поля выбирается по его имени, поэтому одинаковые поля везде выглядят одинаково.
const fieldIcon: Partial<Record<string, LucideIcon>> = {
  date: Calendar, total: Coins, price: Coins, shop: Store, name: Tag, brand: Factory, model: Tag, color: Palette, skein_g: Scale, skein_m: Ruler, w: Scale, qty: Hash, number: Hash, area: Grid2x2,
  width: MoveHorizontal, length: MoveVertical, work_w: MoveHorizontal, work_l: MoveVertical, l: Droplet, url: Link, comment: MessageSquareText, spray_qty: SprayCan, stick_qty: Cylinder, material: Package, backing: Grid2x2, yarn: Spool, frame: FrameIcon,
};
function Control({ label, name, icon, chevron, children }: { label: string; name?: string; icon?: LucideIcon; chevron?: boolean; children: (cls: string) => ReactNode }) {
  const Icon = icon ?? fieldIcon[name ?? ""];
  return <label className="block text-sm text-muted">{label}<span className="relative mt-1.5 block">
    {Icon && <Icon aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" />}
    {children(`block min-h-12 w-full rounded-xl border border-line bg-raised text-base font-medium text-ink transition placeholder:font-normal hover:border-muted focus:border-accent ${Icon ? "pl-11" : "pl-3.5"} ${chevron ? "appearance-none truncate pr-10" : "pr-3.5"}`)}
    {chevron && <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted" />}</span></label>;
}
export const Field = ({ label, icon, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; icon?: LucideIcon }) =>
  <Control label={label} name={p.name} icon={icon}>{(cls) => <input required {...p} className={`${cls} ${p.type === "color" ? "h-12 py-1.5" : ""}`} />}</Control>;
export const Select = ({ label, icon, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; icon?: LucideIcon }) =>
  <Control label={label} name={p.name} icon={icon} chevron>{(cls) => <select {...p} className={cls}>{children}</select>}</Control>;
/** Крупные варианты ответа внутри окна: выбран всегда один. */
export function Choice<T>({ label, value, items, onChange }: { label: string; value: T | undefined; items: [T, string, LucideIcon][]; onChange: (v: T) => void }) {
  return <div role="group" aria-label={label} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>{items.map(([v, text, Icon]) =>
    <button type="button" key={text} aria-pressed={v === value} onClick={() => onChange(v)} className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-raised px-2 py-2 text-sm transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:font-semibold aria-pressed:text-accent"><Icon aria-hidden className="size-5" />{text}</button>)}</div>;
}
/** Выделенная подсказка в окне: что произойдёт после нажатия. */
export const Note = ({ icon: Icon = Info, danger, children }: { icon?: LucideIcon; danger?: boolean; children: ReactNode }) =>
  <div className={`flex items-start gap-3 rounded-xl p-3.5 text-sm ${danger ? "bg-danger/10 text-danger" : "bg-raised text-ink"}`}><Icon aria-hidden className={`mt-px size-[18px] shrink-0 ${danger ? "" : "text-accent"}`} /><div>{children}</div></div>;

export function Chips<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: [T, string, LucideIcon?][] }) {
  return <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">{items.map(([k, label, Icon]) =>
    <button type="button" key={k} aria-pressed={k === value} onClick={() => onChange(k)} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-sm ${k === value ? "border-accent bg-accent/10 font-semibold text-accent" : "border-line bg-surface"}`}>{Icon && <Icon aria-hidden className="size-4 shrink-0" />}{label}</button>)}</div>;
}

type SheetProps = {
  title: string; icon: LucideIcon; submit?: string; submitIcon?: LucideIcon; cancel?: string; danger?: boolean; onClose: () => void; children?: ReactNode;
  /** Верни "stay", чтобы окно осталось открытым. button — value нажатой кнопки отправки. */
  onSubmit?: (f: Record<string, string>, button: string) => Promise<void | "stay">;
  /** Главная кнопка сработает, даже если обязательные поля пусты. */
  lax?: boolean;
};
/** Окно с формой, а без onSubmit просто окно с кнопкой «Закрыть». Закрывается после успешного сохранения, ошибку показывает внутри. */
export function Sheet({ title, icon, submit = t("save"), submitIcon = Check, cancel = t("cancel"), danger, lax, onSubmit, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onClose={onClose} className="sheet">
    <form className="flex max-h-[90dvh] flex-col" onSubmit={async (e) => {
      e.preventDefault();
      if (!onSubmit) return onClose();
      if (busy) return;
      const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      const button = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? "";
      setBusy(true); setError("");
      try { if ((await onSubmit(data, button)) !== "stay") return onClose(); } catch (x) { setError((x as Error).message); }
      setBusy(false);
    }}>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-2xl ${danger ? "bg-danger/15 text-danger" : "bg-accent/15 text-accent"}`}>{createElement(icon, { className: "size-[22px]" })}</span>
        <h2 className="min-w-0 flex-1 break-words text-xl font-bold leading-tight">{title}</h2>
        <button type="button" aria-label={t("close")} onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-raised hover:text-ink"><X aria-hidden className="size-5" /></button></div>
      <div className="space-y-4 overflow-y-auto px-5 py-5">{children}</div>
      <div className="border-t border-line p-4">
        <p role="alert" className="mb-3 text-sm font-medium text-danger empty:hidden">{error}</p>
        {onSubmit ? <div className="grid grid-cols-2 gap-3"><Button onClick={onClose}>{cancel}</Button><Button primary type="submit" icon={submitIcon} disabled={busy} formNoValidate={lax} className={danger ? "bg-danger! hover:brightness-110" : ""}>{submit}</Button></div> : <Button className="w-full" onClick={onClose}>{t("close")}</Button>}
      </div>
    </form>
  </dialog>;
}

/** Выпадающий список с галочками. */
export function MultiSelect<T extends string>({ label, none, items, value, onChange }: { label: string; none: string; items: [T, string, LucideIcon][]; value: T[]; onChange: (v: T[]) => void }) {
  return <div className="text-sm text-muted">{label}<details className="group mt-1.5 rounded-xl border border-line bg-raised text-base text-ink">
    <summary aria-label={label} className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3.5 py-2 font-medium"><Package aria-hidden className="size-[18px] shrink-0 text-muted" /><span className="min-w-0 flex-1">{value.length ? items.filter(([k]) => value.includes(k)).map(([, l]) => l).join(", ") : <span className="font-normal text-muted">{none}</span>}</span><ChevronDown aria-hidden className="size-[18px] shrink-0 text-muted transition group-open:rotate-180" /></summary>
    <div className="border-t border-line p-1">{items.map(([k, l, Icon]) => <label key={k} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-surface">
      <input type="checkbox" className="size-5 accent-accent" checked={value.includes(k)} onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))} /><Icon aria-hidden className="size-4 text-muted" />{l}</label>)}</div>
  </details></div>;
}

export const Thumb = ({ rug }: { rug: Rug }) => <div aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-lg font-semibold text-accent">{rug.name[0].toUpperCase()}</div>;

export function SkeinIcon({ hex, part, label }: { hex: string; part: number; label?: string }) {
  return <span className="relative block h-14 w-10 overflow-hidden rounded-lg border border-white/30 bg-raised">
    <span className="absolute inset-x-0 bottom-0" style={{ height: `${Math.max(6, part * 100)}%`, background: `repeating-linear-gradient(160deg, transparent 0 5px, #0001 5px 7px), ${hex}` }} />
    {label && <span className={`absolute inset-x-0 ${part < 0.5 ? "top-1" : "bottom-1"} mx-0.5 rounded bg-paper/85 text-center text-xs font-medium text-ink`}>{label}</span>}
  </span>;
}

const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };

/** Шкаф. Без picked — просмотр, с picked — выбор мотков для ковра. */
export function Cabinet({ yarns, skeins, picked, onPick, onOpen }: { yarns: Yarn[]; skeins: Skein[]; picked?: Set<string>; onPick?: (ids: Set<string>) => void; onOpen?: (s: Skein) => void }) {
  const sorted = [...yarns].sort((a, b) => light(b.hex) - light(a.hex) || a.color.localeCompare(b.color));
  const toggle = (id: string) => { const n = new Set(picked); if (!n.delete(id)) n.add(id); onPick?.(n); };
  return <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-3 lg:grid-cols-4">{sorted.map((y) => {
    const mine = skeins.filter((s) => s.yarn_id === y.id && s.state === "shelf");
    const open = mine.filter((s) => s.weight_g < s.full_g), fresh = mine.filter((s) => s.weight_g === s.full_g);
    const taken = fresh.filter((s) => picked?.has(s.id));
    return <div key={y.id} className="flex flex-col justify-end pt-4">
      <div className="flex min-h-14 flex-wrap items-end gap-1.5 px-1">
        {open.map((s) => <button type="button" key={s.id} aria-label={`${y.color}, ${s.weight_g} г`} aria-pressed={picked?.has(s.id)} onClick={() => picked ? toggle(s.id) : onOpen?.(s)}
          className="rounded-lg aria-pressed:ring-3 aria-pressed:ring-accent"><SkeinIcon hex={y.hex} part={s.weight_g / s.full_g} label={`${s.weight_g}`} /></button>)}
        {fresh.length > 0 && (picked
          ? <button type="button" aria-label={`${y.color}, +1`} aria-pressed={taken.length > 0} onClick={() => { const s = fresh.find((x) => !picked.has(x.id)); if (s) toggle(s.id); }}
            className="rounded-lg aria-pressed:ring-3 aria-pressed:ring-accent"><SkeinIcon hex={y.hex} part={1} label={`${taken.length}/${fresh.length}`} /></button>
          : <SkeinIcon hex={y.hex} part={1} label={`×${fresh.length}`} />)}
        {taken.length > 0 && <button type="button" aria-label={`${y.color}, −1`} onClick={() => toggle(taken[taken.length - 1].id)} className="size-10 rounded-lg border border-line text-xl">−</button>}
        {!mine.length && <span className="pb-1 text-sm text-accent">{t("yarn.none")}</span>}
      </div>
      <div className="mt-1.5 h-2 rounded-sm bg-shelf" />
      <div className="px-1 pt-1 text-sm leading-tight"><span className="font-semibold">{y.color}</span><div className="text-xs text-muted">{y.model} · {mine.reduce((a, s) => a + s.weight_g, 0)} г</div></div>
    </div>;
  })}</div>;
}
