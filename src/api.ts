import { createContext, useContext } from "react";
import { type Key, lang, t } from "./i18n";

export type Yarn = { id: string; brand: string; model: string; color: string; hex: string; skein_g: number; skein_m: number };
export type Skein = { id: string; yarn_id: string; full_g: number; weight_g: number; state: "shelf" | "rug"; rug_id: string | null };
export type Kind = "canvas" | "backing" | "glue" | "spray" | "stick" | "tool";
export type Material = { id: string; kind: Kind; name: string; qty: number };
export type Stage = "tufting" | "tufted" | "wait_shear" | "shearing" | "ready" | "sold" | "scrapped";
export type Rug = { id: string; canvas_id: string; name: string; width_cm: number; length_cm: number; stage: Stage; has_backing: number; listed: number; list_price: number | null; sold_price: number | null; sold_on: string | null; yarn_g: number; cost: number };
export type Canvas = { id: string; number: number; stretched_on: string; width_cm: number; length_cm: number; work_w_cm: number; work_l_cm: number; stage: "tufting" | "glued" | "cut" | "torn"; frame_id: string; mockup: string | null };
/** Полотно, которое сейчас на раме. */
export const onFrame = (c: Canvas) => c.stage === "tufting" || c.stage === "glued";
export type Frame = { id: string; name: string; width_cm: number; length_cm: number; work_w_cm: number; work_l_cm: number; removed: number };
export type Event = { seq: number; at: string; user: string; type: string; data: any; undone: number; can_undo: number };
export const platforms = ["allegro", "aliexpress", "site", "offline", "other"] as const;
export type Shop = { id: string; name: string; url: string; platform: (typeof platforms)[number]; kinds: string; comment: string };
export type Item = { id: string; purchase_id: string; yarn_id: string | null; material_id: string | null; qty: number; total: number };
export type Purchase = { id: string; bought_on: string; shop_id: string | null; items: Item[] };
export type State = {
  yarn_price_100g: number | null;
  users: { id: string; name: string }[]; frames: Frame[]; yarns: Yarn[]; skeins: Skein[]; materials: Material[]; shops: Shop[];
  purchases: Purchase[];
  canvases: Canvas[]; rugs: Rug[]; events: Event[];
};

export async function request(path: string, body?: object | Blob, user?: string): Promise<State> {
  let res: Response, json: any;
  try {
    res = await fetch(`/api/${path}`, body ? { method: "POST", headers: { "content-type": body instanceof Blob ? body.type : "application/json", "x-user": user ?? "" }, body: body instanceof Blob ? body : JSON.stringify(body) } : {});
    json = await res.json();
  } catch { throw new Error(t("err.network")); }
  if (!res.ok) throw new Error(t(`err.${json.error}` as Key));
  return json;
}

export type App = { s: State; act: (type: string, body: object) => Promise<void>; upload: (path: string, file: Blob) => Promise<void> };

/** Уменьшает картинку до 2000 px по большей стороне и сжимает в JPEG. Прозрачный фон становится белым. */
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.type !== "image/jpeg" && file.type !== "image/png") throw new Error(t("err.bad_image"));
  const img = await createImageBitmap(file).catch(() => { throw new Error(t("err.bad_image")); });
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error(t("err.bad_image")))), "image/jpeg", 0.85));
}
export const AppContext = createContext<App>(null!);
export const useApp = () => useContext(AppContext);

const nf = (n: number, digits = 2) => new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(n);
export const zl = (gr: number) => new Intl.NumberFormat(lang, { style: "currency", currency: "PLN", currencyDisplay: "narrowSymbol" }).format(gr / 100);
export const day = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString(lang);
export const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
/** «12,5» → 1250 при scale = 100. Пустое или неверное число даёт NaN, сервер его не примет. */
export const num = (v: string, scale = 1) => { const s = v.trim().replace(/\s/g, "").replace(",", "."); return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * scale) : NaN; };
export const qty = (kind: Kind | "yarn", n: number) =>
  kind === "canvas" || kind === "backing" ? `${nf(n / 10000)} м²` : kind === "glue" ? `${nf(n / 1000)} л` : kind === "spray" ? `${nf(n / 100)} шт.` : `${n} шт.`;
export const isLow = (y: Yarn, skeins: Skein[]) => skeins.filter((k) => k.yarn_id === y.id && k.state === "shelf").reduce((a, k) => a + k.weight_g, 0) < y.skein_g;
export function eventText(e: Event): string {
  const d = { ...e.data };
  if (e.type === "undo") return t("ev.undo", { what: eventText({ ...e, type: d.type }) });
  if (e.type.startsWith("item.")) d.qty = qty(d.kind, d.qty);
  if (e.type === "purchase.edit") d.date = day(d.date);
  if (e.type === "rug.sell" || e.type === "rug.list") d.price = zl(d.price);
  if (e.type === "rug.finish") d.note = t(d.has_backing ? "back.now" : "back.later").toLowerCase();
  return t(`ev.${e.type}` as Key, d);
}
