import type { Kind } from "../../shared/domain";
import type { Minimum } from "../../shared/types";
import { yarnName } from "../../shared/yarn";
import { must } from "../errors";
import { bad, type Input, int, optionalInt } from "../input";
import type { Tx } from "../tx";
import type { ActionGroup } from "./types";

/** Для чего правило. Инструменты не расходуются, поэтому их в плане нет. */
async function planned(
  tx: Tx,
  rule: { yarn_id: unknown; material_id: unknown },
): Promise<Pick<Minimum, "yarn_id" | "material_id"> & { label: { kind: Kind; name: string } }> {
  if (rule.yarn_id) {
    const yarn = await tx.get("yarns", rule.yarn_id);
    return { yarn_id: yarn.id, material_id: null, label: { kind: "yarn", name: yarnName(yarn) } };
  }
  const { id, kind, name } = await tx.get("materials", rule.material_id);
  if (kind === "tool") bad();
  return { yarn_id: null, material_id: id, label: { kind, name } };
}

const amounts = (p: Input) => ({ min_qty: int(p.min_qty, 0), order_qty: optionalInt(p.order_qty, 1) });

export const planActions = {
  async "plan.add"(tx, p) {
    const { yarn_id, material_id, label } = await planned(tx, { yarn_id: p.yarn_id, material_id: p.material_id }),
      row = amounts(p);
    const same = "SELECT 1 FROM minimums WHERE yarn_id = ?1 OR material_id = ?1";
    must(!(await tx.exists(same, yarn_id ?? material_id)), "plan_exists");
    tx.insert("minimums", { yarn_id, material_id, ...row });
    return { ...label, qty: row.min_qty };
  },

  async "plan.edit"(tx, p) {
    const rule = await tx.get("minimums", p.rule_id),
      row = amounts(p);
    tx.update("minimums", rule, row);
    return { ...(await planned(tx, rule)).label, qty: row.min_qty };
  },

  async "plan.remove"(tx, p) {
    const rule = await tx.get("minimums", p.rule_id);
    await tx.remove("minimums", rule.id);
    return { ...(await planned(tx, rule)).label, qty: rule.min_qty };
  },
} satisfies ActionGroup;
