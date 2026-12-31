import type { Kind } from "../../shared/domain";
import { kindColor, kindIcon } from "../lib/icons";
import { IconTile } from "./basic";

/** Значок материала в его цвете. className: размер. */
export function KindIcon({ kind, className = "size-4" }: { kind: Kind; className?: string }) {
  const Icon = kindIcon[kind];
  return <Icon aria-hidden className={`shrink-0 ${kindColor[kind]} ${className}`} />;
}

/** То же на плитке, у строки товара. Пряжа серая: рядом кружок с её собственным цветом, второй цвет сбивает. */
export const KindTile = ({ kind }: { kind: Kind }) => (
  <IconTile icon={kindIcon[kind]} color={kind === "yarn" ? undefined : kindColor[kind]} />
);
