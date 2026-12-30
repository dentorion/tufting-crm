import { RUG_KINDS } from "../../shared/domain";
import { optionalInt } from "../input";
import type { ActionGroup } from "./types";

export const normActions = {
  /** Присылают все виды сразу. Вида нет в запросе: поле пустое, расход не задан. */
  async "norms.save"(tx, p) {
    const now = await tx.all("rug_norms"),
      norms: { kind: string; qty: number | null }[] = [];
    for (const kind of RUG_KINDS) {
      const qty = optionalInt(p[kind], 0),
        old = now.find((n) => n.id === kind);
      if (qty === (old?.qty ?? null)) continue;
      if (qty === null) await tx.remove("rug_norms", kind);
      else if (old) tx.update("rug_norms", old, { qty });
      else tx.insert("rug_norms", { id: kind, qty });
      norms.push({ kind, qty });
    }
    return { norms };
  },
} satisfies ActionGroup;
