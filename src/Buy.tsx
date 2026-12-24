import { Check, ExternalLink, Package, PackagePlus, Palette, Pencil, Plus, Receipt, ShoppingCart, Store, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { day, type Item, type Kind, num, platforms, type Purchase, qty, type Shop, type State, today, useApp, zl } from "./api";
import { type Key, t } from "./i18n";
import { kindIcon } from "./icons";
import { Button, Card, Field, IconTile, MultiSelect, Muted, Note, Row, Select, Sheet, Title } from "./ui";

const kinds: (Kind | "yarn")[] = ["yarn", "canvas", "backing", "glue", "spray", "stick", "tool"];

const itemKind = (s: State, i: Item) => (i.yarn_id ? "yarn" : s.materials.find((m) => m.id === i.material_id)!.kind);
const itemName = (s: State, i: Item) => { const y = s.yarns.find((x) => x.id === i.yarn_id); return y ? `${y.color}, ${y.model}` : s.materials.find((m) => m.id === i.material_id)!.name; };
const decimal = (n: number) => String(n).replace(".", ",");

function ItemLine({ item, children }: { item: Item; children?: ReactNode }) {
  const { s } = useApp(), kind = itemKind(s, item), yarn = s.yarns.find((y) => y.id === item.yarn_id);
  return <div className="flex items-center gap-3 py-2.5"><IconTile icon={kindIcon[kind]} />
    <div className="min-w-0 flex-1"><div className="flex items-center gap-2 font-medium">{yarn && <span aria-hidden className="size-3.5 shrink-0 rounded border border-white/30" style={{ background: yarn.hex }} />}<span className="min-w-0 break-words">{itemName(s, item)}</span></div><Muted>{qty(kind, item.qty)}</Muted></div>
    <span className="whitespace-nowrap font-semibold">{zl(item.total)}</span>{children}</div>;
}

/** Одно окно и для новой закупки, и для правки. Каждый товар записывается сразу. */
function BuySheet({ purchase, onClose }: { purchase: Purchase | null; onClose: () => void }) {
  const { s, act } = useApp();
  const [purchaseId] = useState(() => purchase?.id ?? crypto.randomUUID());
  const saved = s.purchases.find((p) => p.id === purchaseId), items = saved?.items ?? [];
  const [kind, setKind] = useState<Kind | "yarn">("yarn"), [picked, setPicked] = useState<Record<string, string>>({});
  // round меняется после каждого товара и очищает поля. dirty: в них уже что-то ввели.
  const [editing, setEditing] = useState<Item | null>(null), [round, setRound] = useState(0), [dirty, setDirty] = useState(false), [error, setError] = useState("");
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { if (editing) panel.current?.scrollIntoView({ block: "start" }); }, [editing]);
  const options = kind === "yarn" ? s.yarns.map((y) => ({ id: y.id, name: `${y.color}, ${y.model}` })) : s.materials.filter((m) => m.kind === kind);
  const id = picked[kind] ?? options[0]?.id ?? "";
  const cloth = kind === "canvas" || kind === "backing", scale = kind === "glue" ? 1000 : kind === "spray" ? 100 : 1;
  const old = editing && itemKind(s, editing) === kind ? editing : null;
  const same = old && id && (old.yarn_id ?? old.material_id) === id;
  const yarn = same ? s.yarns.find((y) => y.id === id) : undefined, material = same ? s.materials.find((m) => m.id === id) : undefined;
  const reset = () => { setEditing(null); setDirty(false); setError(""); setRound((n) => n + 1); };
  const edit = (i: Item) => { const k = itemKind(s, i); reset(); setKind(k); setPicked({ ...picked, [k]: (i.yarn_id ?? i.material_id)! }); setEditing(i); };
  const remove = (i: Item) => act("item.remove", { item_id: i.id }).then(() => { if (editing?.id === i.id) reset(); setError(""); }, (e) => setError(e.message));

  return <Sheet icon={ShoppingCart} title={purchase ? t("buy.edit", { d: day(saved?.bought_on ?? purchase.bought_on) }) : t("buy.new")} submit={t("buy.done")} cancel={t(items.length ? "close" : "cancel")} lax={items.length > 0 && !dirty} onClose={onClose} onSubmit={async (f, button) => {
    const head = { purchase_id: purchaseId, date: f.date, shop_id: f.shop || null };
    if (button !== "item" && items.length && !dirty) {
      if (saved && (saved.bought_on !== head.date || saved.shop_id !== head.shop_id)) await act("purchase.edit", head);
      return;
    }
    const what = kind === "yarn" ? { yarn_id: id || null, brand: f.brand, model: f.model, color: f.color, hex: f.hex, skein_g: num(f.skein_g ?? ""), skein_m: num(f.skein_m ?? "") } : { material_id: id || null, name: f.name };
    const amount = f.area !== undefined ? num(f.area, 10000) : cloth ? num(f.width) * num(f.length) : num(f.qty, scale);
    await act(editing ? "item.edit" : "item.add", { ...head, ...what, kind, qty: amount, total: num(f.total, 100), item_id: editing?.id });
    // После новой пряжи снова предлагаем новую: обычно в закупке несколько цветов.
    setPicked({ ...picked, [kind]: id });
    reset();
    if (button === "item") return "stay";
  }}>
    <div className="grid grid-cols-2 gap-3"><Field label={t("f.date")} name="date" type="date" defaultValue={purchase?.bought_on ?? today()} />
      <Select label={t("f.shop")} name="shop" defaultValue={purchase?.shop_id ?? ""}><option value="">{t("f.none")}</option>{s.shops.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></div>
    {items.length > 0 && <section aria-live="polite" aria-label={t("buy.inside")} className="rounded-2xl border border-line px-4 py-2">
      <div className="flex items-center justify-between py-2"><h3 className="font-semibold">{t("buy.inside")} · {items.length}</h3><span className="text-lg font-bold text-accent">{zl(items.reduce((a, i) => a + i.total, 0))}</span></div>
      {items.map((i) => <div key={i.id} className={`-mx-2 rounded-xl border-t border-line px-2 ${editing?.id === i.id ? "bg-accent/10" : ""}`}><ItemLine item={i}>
        <span className="flex shrink-0"><button type="button" aria-label={t("buy.itemEdit", { name: itemName(s, i) })} onClick={() => edit(i)} className="grid h-11 w-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink"><Pencil aria-hidden className="size-4" /></button>
          <button type="button" aria-label={t("buy.itemRemove", { name: itemName(s, i) })} onClick={() => remove(i)} className="grid h-11 w-9 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"><Trash2 aria-hidden className="size-4" /></button></span></ItemLine></div>)}</section>}
    <p role="alert" className="text-sm font-medium text-danger empty:hidden">{error}</p>
    <section ref={panel} aria-label={t(editing ? "buy.editItem" : "buy.newItem")} className={`space-y-4 rounded-2xl border p-4 ${editing ? "border-accent" : "border-line"}`} onInput={(e) => { if (e.target instanceof HTMLInputElement) setDirty(true); }}>
      <h3 className="flex items-center gap-2 font-semibold">{editing ? <Pencil aria-hidden className="size-4 text-accent" /> : <PackagePlus aria-hidden className="size-[18px] text-accent" />}{t(editing ? "buy.editItem" : "buy.newItem")}</h3>
      <Select label={t("f.what")} icon={kindIcon[kind]} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{kinds.map((k) => <option key={k} value={k}>{t(`kind.${k}` as Key)}</option>)}</Select>
      {options.length > 0 && <Select label={t(kind === "yarn" ? "yarn.which" : "f.material")} icon={kind === "yarn" ? Palette : Package} value={id} onChange={(e) => setPicked({ ...picked, [kind]: e.target.value })}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}<option value="">+ {t(kind === "yarn" ? "yarn.new" : "f.newMaterial")}</option></Select>}
      <div key={`${round} ${kind} ${same}`} className="space-y-4">
        {kind === "yarn" && (!id || yarn) && <><div className="grid grid-cols-2 gap-3"><Field label={t("yarn.brand")} name="brand" defaultValue={yarn?.brand} /><Field label={t("yarn.model")} name="model" defaultValue={yarn?.model} /></div>
          <div className="grid grid-cols-[1fr_6.5rem] items-end gap-3"><Field label={t("yarn.color")} name="color" defaultValue={yarn?.color} /><Field label={t("yarn.hex")} name="hex" type="color" defaultValue={yarn?.hex ?? "#d8c3a5"} /></div>
          <div className="grid grid-cols-2 gap-3"><Field label={t("yarn.skeinG")} name="skein_g" inputMode="numeric" defaultValue={yarn?.skein_g ?? 100} /><Field label={t("yarn.skeinM")} name="skein_m" inputMode="numeric" defaultValue={yarn?.skein_m ?? 100} /></div>
          {yarn && <Note>{t("buy.yarnHint")}</Note>}</>}
        {kind !== "yarn" && (!id || material) && <Field label={t("f.name")} name="name" defaultValue={material?.name ?? (kind === "tool" ? "" : t(`kind.${kind}` as Key))} />}
        {cloth && !old ? <><div className="grid grid-cols-2 gap-3"><Field label={t("f.width")} name="width" inputMode="numeric" /><Field label={t("f.length")} name="length" inputMode="numeric" /></div><Field label={t("f.total")} name="total" inputMode="decimal" /></>
          : <div className="grid grid-cols-2 gap-3">{cloth ? <Field label={t("f.area")} name="area" inputMode="decimal" defaultValue={decimal(old!.qty / 10000)} />
            : <Field label={t(kind === "yarn" ? "yarn.count" : kind === "glue" ? "f.liters" : kind === "spray" ? "f.cans" : "f.pieces")} name="qty" inputMode="decimal" defaultValue={old ? decimal(old.qty / scale) : ""} />}
            <Field label={t("f.total")} name="total" inputMode="decimal" defaultValue={old ? decimal(old.total / 100) : ""} /></div>}
      </div>
      <div className="flex flex-wrap gap-2"><Button type="submit" value="item" icon={editing ? Check : Plus} className="flex-1 whitespace-nowrap border-accent! text-accent">{t(editing ? "buy.saveItem" : "buy.addItem")}</Button>
        {editing && <Button className="flex-1 whitespace-nowrap" onClick={reset}>{t("buy.stopEdit")}</Button>}</div>
    </section>
  </Sheet>;
}

function ShopSheet({ shop, onClose }: { shop: Shop | null; onClose: () => void }) {
  const { act } = useApp();
  const [platform, setPlatform] = useState<Shop["platform"]>(shop?.platform ?? "allegro"), [bought, setBought] = useState((shop?.kinds.split(",").filter(Boolean) ?? []) as (Kind | "yarn")[]);
  const optional = platform === "offline" || platform === "other";
  return <Sheet icon={Store} title={t(shop ? "buy.editShop" : "buy.addShop")} onClose={onClose} onSubmit={(f) => {
    const body = { name: f.name, url: f.url.trim(), comment: f.comment.trim(), platform, kinds: bought };
    return shop ? act("shop.edit", { ...body, shop_id: shop.id }) : act("shop.add", body);
  }}>
    <Field label={t("f.name")} name="name" maxLength={120} defaultValue={shop?.name} />
    <Select label={t("shop.platform")} icon={ShoppingCart} value={platform} onChange={(e) => setPlatform(e.target.value as Shop["platform"])}>{platforms.map((p) => <option key={p} value={p}>{t(`platform.${p}`)}</option>)}</Select>
    <Field label={t(optional ? "shop.linkOptional" : "f.link")} name="url" type="url" placeholder="https://" required={!optional} defaultValue={shop?.url} />
    <MultiSelect label={t("shop.kinds")} none={t("shop.kindsNone")} value={bought} onChange={setBought} items={kinds.map((k) => [k, t(`kind.${k}` as Key), kindIcon[k]])} />
    <Field label={t("shop.comment")} name="comment" required={false} maxLength={200} placeholder={t("shop.commentHint")} defaultValue={shop?.comment} />
  </Sheet>;
}

export function Buy() {
  const { s } = useApp();
  const [open, setOpen] = useState<"" | "buy" | "shop">(""), [shop, setShop] = useState<Shop | null>(null), [purchase, setPurchase] = useState<Purchase | null>(null);
  return <div className="space-y-4">
    <Button primary className="w-full md:w-auto" icon={Plus} onClick={() => { setPurchase(null); setOpen("buy"); }}>{t("buy.add")}</Button>
    <Card><Title icon={Store}>{t("buy.shops")}</Title>
      {s.shops.map((x) => <Row key={x.id}><div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">{x.url ? <a className="inline-flex items-center gap-1.5 font-semibold text-accent underline underline-offset-4" href={x.url} target="_blank" rel="noreferrer">{x.name}<ExternalLink aria-hidden className="size-4" /></a> : <span className="font-semibold">{x.name}</span>}<span className="rounded-md bg-raised px-2 py-0.5 text-xs text-muted">{t(`platform.${x.platform}`)}</span></div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">{(x.kinds.split(",").filter(Boolean) as (Kind | "yarn")[]).map((k) => { const Icon = kindIcon[k]; return <span key={k} className="inline-flex items-center gap-1.5"><Icon aria-hidden className="size-4" />{t(`kind.${k}` as Key)}</span>; })}</div>
        {x.comment && <div className="break-words text-sm">{x.comment}</div>}</div>
        <Button aria-label={`${t("frames.edit")}: ${x.name}`} icon={Pencil} className="px-3" onClick={() => { setShop(x); setOpen("shop"); }} /></Row>)}
      <Button icon={Plus} className="mt-3" onClick={() => { setShop(null); setOpen("shop"); }}>{t("buy.addShop")}</Button></Card>
    <Card><Title icon={Receipt}>{t("buy.list")}</Title>{!s.purchases.length && <Muted>{t("empty")}</Muted>}
      {s.purchases.map((p) => <article key={p.id} className="mt-3 rounded-2xl border border-line px-4 py-2">
        <div className="flex items-center gap-3 py-1"><div className="min-w-0 flex-1"><div className="font-semibold">{day(p.bought_on)}</div><Muted>{s.shops.find((x) => x.id === p.shop_id)?.name ?? t("f.shop") + ": " + t("f.none").toLowerCase()}</Muted></div>
          <span className="whitespace-nowrap text-lg font-bold">{zl(p.items.reduce((a, i) => a + i.total, 0))}</span>
          <Button icon={Pencil} aria-label={t("buy.itemEdit", { name: t("buy.edit", { d: day(p.bought_on) }) })} className="px-3" onClick={() => { setPurchase(p); setOpen("buy"); }} /></div>
        {p.items.map((i) => <div key={i.id} className="border-t border-line"><ItemLine item={i} /></div>)}</article>)}</Card>
    {open === "buy" && <BuySheet purchase={purchase} onClose={() => setOpen("")} />}
    {open === "shop" && <ShopSheet shop={shop} onClose={() => setOpen("")} />}
  </div>;
}
