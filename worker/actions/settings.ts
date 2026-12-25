import { MAX_LENGTH, RUG_STEPS } from "../../shared/domain";
import type { Platform, RugRow, Status, Yarn } from "../../shared/types";
import { sameName } from "../../shared/yarn";
import { allBrands, allYarns, mergeYarn, modelsOf, twinOf } from "../catalog";
import { must } from "../errors";
import { type Input, oneOf, text } from "../input";
import type { Tx } from "../tx";
import type { Actions } from "./types";

type Named = { id: string; name: string };

/** Название из формы, которого в этом списке ещё нет. self: запись, которую переименовывают. */
function freeName(p: Input, list: Named[], self?: Named): string {
  const name = text(p.name, MAX_LENGTH.listName);
  must(!list.some((x) => x.id !== self?.id && sameName(x.name, name)), "name_taken");
  return name;
}

const platforms = async (tx: Tx) =>
  (await tx.db.prepare("SELECT * FROM platforms WHERE removed = 0").all<Platform>()).results;
const statuses = async (tx: Tx) => (await tx.db.prepare("SELECT * FROM statuses").all<Status>()).results;

/** Переименование в справочнике меняет название и у купленной пряжи. Совпавшую с другой соединяем с ней. */
async function renameYarns(
  tx: Tx,
  where: Pick<Yarn, "brand"> & Partial<Yarn>,
  patch: Partial<Yarn>,
  isConfirmed: boolean,
) {
  let yarns = await allYarns(tx);
  for (const y of yarns.filter((x) => x.brand === where.brand && (!where.model || x.model === where.model))) {
    const changed = { ...y, ...patch },
      twin = twinOf(yarns, changed, isConfirmed);
    if (twin) await mergeYarn(tx, y, twin);
    else tx.update("yarns", y, patch);
    yarns = twin ? yarns.filter((x) => x !== y) : yarns.map((x) => (x === y ? changed : x));
  }
}

export const settingsActions: Actions = {
  async "platform.add"(tx, p) {
    const name = freeName(p, await platforms(tx));
    tx.insert("platforms", { name });
    return { name };
  },
  async "platform.edit"(tx, p) {
    const old = await tx.get("platforms", p.id),
      name = freeName(p, await platforms(tx), old);
    tx.update("platforms", old, { name });
    return { from: old.name, name };
  },
  /** Прячет площадку из выбора. В старых продажах название остаётся. */
  async "platform.remove"(tx, p) {
    const old = await tx.get("platforms", p.id);
    must(!old.removed, "not_found");
    tx.update("platforms", old, { removed: 1 });
    return { name: old.name };
  },

  async "status.add"(tx, p) {
    const stage = oneOf(p.stage, RUG_STEPS),
      all = await statuses(tx),
      name = freeName(p, all);
    const last = Math.max(0, ...all.filter((s) => s.stage === stage).map((s) => s.sort));
    tx.insert("statuses", { name, stage, sort: last + 1 });
    return { name };
  },
  async "status.edit"(tx, p) {
    const old = await tx.get("statuses", p.id),
      name = freeName(p, await statuses(tx), old);
    tx.update("statuses", old, { name });
    return { from: old.name, name };
  },
  /** Меняет свой статус местами с соседом на том же этапе. */
  async "status.move"(tx, p) {
    const status = await tx.get("statuses", p.id);
    must(!status.system, "status_system");
    const own = (await statuses(tx))
      .filter((s) => s.stage === status.stage && !s.system)
      .sort((a, b) => a.sort - b.sort);
    const other = own[own.findIndex((s) => s.id === status.id) + (p.up === true ? -1 : 1)];
    must(other, "not_found");
    tx.update("statuses", status, { sort: other.sort });
    tx.update("statuses", other, { sort: status.sort });
    return { name: status.name };
  },
  /** Ковры с этим статусом возвращаются к основному статусу этапа. */
  async "status.remove"(tx, p) {
    const old = await tx.get("statuses", p.id);
    must(!old.system, "status_system");
    const { results } = await tx.db.prepare("SELECT * FROM rugs WHERE status_id = ?").bind(old.id).all<RugRow>();
    for (const rug of results) tx.update("rugs", rug, { status_id: null });
    await tx.remove("statuses", old.id);
    return { name: old.name };
  },

  async "brand.add"(tx, p) {
    const name = freeName(p, await allBrands(tx));
    tx.insert("brands", { name });
    return { name };
  },
  async "brand.edit"(tx, p) {
    const old = await tx.get("brands", p.id),
      name = freeName(p, await allBrands(tx), old);
    tx.update("brands", old, { name });
    await renameYarns(tx, { brand: old.name }, { brand: name }, p.merge === true);
    return { from: old.name, name };
  },
  /** Убирает фирму с моделями из подсказок. Купленная пряжа не меняется. */
  async "brand.remove"(tx, p) {
    const old = await tx.get("brands", p.id);
    for (const m of await modelsOf(tx, old.id)) await tx.remove("models", m.id);
    await tx.remove("brands", old.id);
    return { name: old.name };
  },

  async "model.add"(tx, p) {
    const brand = await tx.get("brands", p.brand_id),
      name = freeName(p, await modelsOf(tx, brand.id));
    tx.insert("models", { brand_id: brand.id, name });
    return { name, brand: brand.name };
  },
  async "model.edit"(tx, p) {
    const old = await tx.get("models", p.id),
      brand = await tx.get("brands", old.brand_id),
      name = freeName(p, await modelsOf(tx, brand.id), old);
    tx.update("models", old, { name });
    await renameYarns(tx, { brand: brand.name, model: old.name }, { model: name }, p.merge === true);
    return { from: old.name, name, brand: brand.name };
  },
  async "model.remove"(tx, p) {
    const old = await tx.get("models", p.id),
      brand = await tx.get("brands", old.brand_id);
    await tx.remove("models", old.id);
    return { name: old.name, brand: brand.name };
  },
};
