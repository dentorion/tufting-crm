import {
  Camera,
  BadgeCheck,
  BellPlus,
  Calculator,
  CalendarClock,
  Check,
  ClipboardCheck,
  createLucideIcon,
  Factory,
  Frame,
  Gift,
  Grid2x2,
  Hourglass,
  House,
  Image as ImageIcon,
  Layers,
  Link,
  ListChecks,
  type LucideIcon,
  Megaphone,
  Package,
  PackageMinus,
  PackageX,
  PaintBucket,
  Pencil,
  Plus,
  RotateCcw,
  Ruler,
  Scale,
  Scissors,
  ShoppingCart,
  Spool,
  SprayCan,
  Unlink,
  Unlink2,
  Store,
  Tag,
  Trash2,
  Undo2,
  Wrench,
  Palette,
  DatabaseBackup,
} from "lucide-react";
import { type Kind, KINDS, type RugStep } from "../../shared/domain";
import type { EventType } from "../../shared/events";

/** Клеевые палочки для пистолета: в наборе lucide такой иконки нет. */
const TILT = "rotate(-45 12 12)";
const GlueSticks = createLucideIcon("glue-sticks", [
  ["rect", { x: "2", y: "5.5", width: "17", height: "4.5", rx: "1.5", transform: TILT, key: "first" }],
  ["path", { d: "M15.5 5.5a1.5 2.25 0 0 0 0 4.5", transform: TILT, key: "first-end" }],
  ["rect", { x: "5", y: "14", width: "17", height: "4.5", rx: "1.5", transform: TILT, key: "second" }],
  ["path", { d: "M18.5 14a1.5 2.25 0 0 0 0 4.5", transform: TILT, key: "second-end" }],
]);

// Один смысл — одна иконка на всех экранах.
export const kindIcon: Record<Kind, LucideIcon> = {
  yarn: Spool,
  canvas: Layers,
  backing: Grid2x2,
  glue: PaintBucket,
  spray: SprayCan,
  stick: GlueSticks,
  tool: Wrench,
};

export const stageIcon = {
  tufting: Frame,
  tufted: PaintBucket,
  wait_shear: Hourglass,
  shearing: Scissors,
  ready: Package,
  listed: Store,
  sold: BadgeCheck,
  gifted: Gift,
} satisfies Record<RugStep, LucideIcon>;
/** Ряд цветов для значков. Сами цвета у каждой палитры свои, они в style.css. */
const COLOR_ROW = [
  "text-row-1",
  "text-row-2",
  "text-row-3",
  "text-row-4",
  "text-row-5",
  "text-row-6",
  "text-row-7",
] as const;
/** Этапы и материалы идут по ряду в своём порядке: первый этап и первый материал одного цвета. */
const inRow = <T extends string>(keys: readonly T[]) =>
  Object.fromEntries(keys.map((key, i) => [key, COLOR_ROW[i]])) as Record<T, string>;
const steps = inRow(["tufting", "wait_shear", "shearing", "ready", "listed", "sold", "gifted"]);
export const stageColor: Record<RugStep, string> = { ...steps, tufted: steps.tufting };
export const kindColor: Record<Kind, string> = inRow(KINDS);
/** Блоки «Главной», которые не про один этап или материал. Соседние блоки разного цвета. */
export const blockColor = { low: COLOR_ROW[6], costs: COLOR_ROW[3], events: COLOR_ROW[2], production: COLOR_ROW[4] };

/** Правки и всё, чего здесь нет, с карандашом. */
const events: Partial<Record<EventType, LucideIcon>> = {
  "item.add": ShoppingCart,
  "item.edit": Pencil,
  "item.remove": Trash2,
  "purchase.edit": Pencil,
  "shop.add": Store,
  "shop.edit": Pencil,
  "shop.remove": Trash2,

  "yarn.add_open": Spool,
  "skein.adjust": Scale,
  "skein.take": Spool,
  "skein.back": Undo2,
  "skein.return": RotateCcw,
  "stock.writeoff": PackageMinus,
  "stock.recount": ClipboardCheck,
  "spray.empty": SprayCan,
  "plan.add": BellPlus,
  "plan.edit": Pencil,
  "plan.remove": Trash2,
  "norms.save": Calculator,
  "production.add": CalendarClock,
  "production.done": Check,
  "production.reopen": RotateCcw,
  "production.remove": Trash2,

  "frame.add": Plus,
  "frame.edit": Pencil,
  "frame.remove": Trash2,
  "canvas.stretch": Frame,
  "canvas.mockup": ImageIcon,
  "canvas.mockup_remove": Trash2,
  "canvas.areas": Ruler,
  "canvas.glue": PaintBucket,
  "canvas.unframe": Unlink2,
  "canvas.tear": Trash2,

  "rug.add": Plus,
  "rug.edit": Pencil,
  "rug.remove": Trash2,
  "rug.photo_add": Camera,
  "rug.photo_replace": Camera,
  "rug.photo_remove": Trash2,
  "images.remove": Trash2,
  "rug.shear": Scissors,
  "rug.spoil": Trash2,
  "rug.finish": Package,
  "rug.back": Grid2x2,
  "rug.list": Store,
  "rug.relist": Store,
  "rug.unlist": Tag,
  "rug.sell": BadgeCheck,
  "sale.edit": Pencil,
  "rug.return": PackageX,
  "rug.enter": Plus,
  "rug.gift": Gift,
  "gift.edit": Pencil,
  "rug.home": House,
  "home.return": Undo2,
  "usage.save": Calculator,
  "usage.remove": Calculator,

  "rug.status": Tag,
  "ad.add": Megaphone,
  "ad.status": Megaphone,
  "ad.link": Link,
  "ad.unlink": Unlink,
  "ad.remove": Trash2,
  "platform.add": Megaphone,
  "platform.remove": Trash2,
  "status.add": ListChecks,
  "status.move": ListChecks,
  "status.remove": Trash2,
  "brand.add": Factory,
  "brand.remove": Trash2,
  "model.add": Spool,
  "model.remove": Trash2,
  "color.add": Palette,
  "color.remove": Trash2,

  "import.all": DatabaseBackup,
  "import.purchases": ShoppingCart,

  undo: Undo2,
};
export const eventIcon = (type: EventType): LucideIcon => events[type] ?? Pencil;
