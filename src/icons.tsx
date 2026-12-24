import { BadgeCheck, Cylinder, Frame, Grid2x2, Hourglass, Image as ImageIcon, Layers, type LucideIcon, Package, PaintBucket, Pencil, Plus, RotateCcw, Scale, Scissors, ShoppingCart, Spool, SprayCan, Store, Tag, Trash2, Undo2, Wrench } from "lucide-react";
import type { Kind } from "./api";

// Один смысл — одна иконка на всех экранах.
export const kindIcon: Record<Kind | "yarn", LucideIcon> = { yarn: Spool, canvas: Layers, backing: Grid2x2, glue: PaintBucket, spray: SprayCan, stick: Cylinder, tool: Wrench };
export const stageIcon = { tufting: Frame, wait_shear: Hourglass, shearing: Scissors, ready: Package, listed: Store, sold: BadgeCheck } satisfies Record<string, LucideIcon>;
const events: Record<string, LucideIcon> = {
  "item.add": ShoppingCart, "item.edit": Pencil, "item.remove": Trash2, "purchase.edit": Pencil, "yarn.add_open": Spool, "skein.adjust": Scale, "skein.take": Spool, "skein.return": RotateCcw, "shop.add": Store, "shop.edit": Pencil, "canvas.mockup": ImageIcon, "canvas.mockup_remove": Trash2,
  "frame.add": Plus, "frame.edit": Pencil, "frame.remove": Trash2, "canvas.stretch": Frame, "canvas.glue": PaintBucket, "canvas.cut": Scissors, "canvas.tear": Trash2,
  "rug.add": Plus, "rug.tufted": Spool, "rug.shear": Scissors, "rug.finish": Package, "rug.back": Grid2x2, "rug.list": Store, "rug.unlist": Tag, "rug.sell": BadgeCheck, undo: Undo2,
};
export const eventIcon = (type: string): LucideIcon => events[type] ?? Pencil;
