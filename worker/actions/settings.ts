import { MAX_LENGTH, RUG_STEPS } from "../../shared/domain";
import type { Yarn } from "../../shared/types";
import { sameName } from "../../shared/names";
import { sameYarn, yarnName } from "../../shared/yarn";
import { forgetYarn, mergeYarn, mustBeNewColor, twinOf } from "../catalog";
import { must } from "../errors";
import { hexColor, type Input, oneOf, optionalTitle, title } from "../input";
import type { Tx } from "../tx";
import type { ActionGroup } from "./types";

/** Граммы и метры в мотке, пока настоящие не узнали из закупки. */
const DEFAULT_SKEIN = 100;

type Named = { id: string; name: string };

/** Название из формы, которого в этом списке ещё нет. self: запись, которую переименовывают. */
export function freeName(p: Input, list: Named[], self?: Named, max: number = MAX_LENGTH.listName): string {
  const name = title(p.name, max);
  must(!list.some((x) => x.id !== self?.id && sameName(x.name, name)), "name_taken");
  return name;
}

const platforms = (tx: Tx) => tx.all("platforms", { removed: 0 });
const statuses = (tx: Tx) => tx.all("statuses");

type Where = Pick<Yarn, "brand"> & Partial<Yarn>;
/** Пряжа фирмы, а если указана модель, то этой модели. */
const isOf = (where: Where) => (y: Yarn) =>
  sameName(y.brand, where.brand) && (!where.model || sameName(y.model, where.model));
async function forgetYarns(tx: Tx, where: Where) {
  for (const y of (await tx.all("yarns")).filter(isOf(where))) await forgetYarn(tx, y);
}

const YARN_COLOR = ["color", "color_name", "hex"] as const;
const colorInput = (p: Input) => ({
  color: title(p.color, MAX_LENGTH.name),
  color_name: optionalTitle(p.color_name, MAX_LENGTH.name),
  hex: hexColor(p.hex),
});

/** Переименование в справочнике меняет название и у купленной пряжи. Совпавшую с другой соединяем с ней. */
async function renameYarns(tx: Tx, where: Where, patch: Partial<Yarn>, isConfirmed: boolean) {
  let yarns = await tx.all("yarns");
  for (const y of yarns.filter(isOf(where))) {
    const changed = { ...y, ...patch },
      twin = twinOf(yarns, changed, isConfirmed);
    if (twin) await mergeYarn(tx, y, twin);
    else tx.update("yarns", y, patch);
    yarns = twin ? yarns.filter((x) => x !== y) : yarns.map((x) => (x === y ? changed : x));
  }
}

/** Новая площадка: из списка в «Ещё» или прямо из окна, где выставляют ковёр.
 *  Если такую раньше убрали, возвращаем её: иначе ковры и продажи разошлись бы по двум одинаковым. */
export async function addPlatform(tx: Tx, name: unknown): Promise<Named> {
  const row = { name: freeName({ name }, await platforms(tx)) },
    removed = (await tx.all("platforms", { removed: 1 })).find((x) => sameName(x.name, row.name));
  if (removed) {
    tx.update("platforms", removed, { removed: 0 });
    return removed;
  }
  return { id: tx.insert("platforms", row), ...row };
}

export const settingsActions = {
  async "platform.add"(tx, p) {
    const { name } = await addPlatform(tx, p.name);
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
    for (const rug of await tx.all("rugs", { status_id: old.id })) tx.update("rugs", rug, { status_id: null });
    await tx.remove("statuses", old.id);
    return { name: old.name };
  },

  async "brand.add"(tx, p) {
    const name = freeName(p, await tx.all("brands"));
    tx.insert("brands", { name });
    return { name };
  },
  async "brand.edit"(tx, p) {
    const old = await tx.get("brands", p.id),
      name = freeName(p, await tx.all("brands"), old);
    tx.update("brands", old, { name });
    await renameYarns(tx, { brand: old.name }, { brand: name }, p.merge === true);
    return { from: old.name, name };
  },
  /** Убирает фирму с моделями и цветами из списка. Купленная пряжа не меняется. */
  async "brand.remove"(tx, p) {
    const old = await tx.get("brands", p.id);
    for (const m of await tx.all("models", { brand_id: old.id })) await tx.remove("models", m.id);
    await tx.remove("brands", old.id);
    await forgetYarns(tx, { brand: old.name });
    return { name: old.name };
  },

  async "model.add"(tx, p) {
    const brand = await tx.get("brands", p.brand_id),
      name = freeName(p, await tx.all("models", { brand_id: brand.id }));
    tx.insert("models", { brand_id: brand.id, name });
    return { name, brand: brand.name };
  },
  async "model.edit"(tx, p) {
    const old = await tx.get("models", p.id),
      brand = await tx.get("brands", old.brand_id),
      name = freeName(p, await tx.all("models", { brand_id: brand.id }), old);
    tx.update("models", old, { name });
    await renameYarns(tx, { brand: brand.name, model: old.name }, { model: name }, p.merge === true);
    return { from: old.name, name, brand: brand.name };
  },
  async "model.remove"(tx, p) {
    const old = await tx.get("models", p.id),
      brand = await tx.get("brands", old.brand_id);
    await tx.remove("models", old.id);
    await forgetYarns(tx, { brand: brand.name, model: old.name });
    return { name: old.name, brand: brand.name };
  },

  /** Цвет модели. Если такой раньше убрали, возвращаем его. */
  async "color.add"(tx, p) {
    const model = await tx.get("models", p.model_id),
      brand = await tx.get("brands", model.brand_id),
      yarn = { brand: brand.name, model: model.name, ...colorInput(p), removed: 0 };
    const yarns = await tx.all("yarns"),
      known = yarns.find((y) => sameYarn(y, yarn));
    must(!known || known.removed, "yarn_taken", known && yarnName(known));
    if (known) tx.update("yarns", known, yarn);
    else {
      mustBeNewColor(yarns, yarn, p.new_name === true);
      const like = yarns.findLast(isOf(yarn));
      tx.insert("yarns", { ...yarn, skein_g: like?.skein_g ?? DEFAULT_SKEIN, skein_m: like?.skein_m ?? DEFAULT_SKEIN });
    }
    return { name: yarnName(yarn) };
  },
  async "color.edit"(tx, p) {
    const old = await tx.get("yarns", p.id),
      patch = colorInput(p),
      others = (await tx.all("yarns")).filter((y) => y.id !== old.id),
      next = { ...old, ...patch };
    const twin = others.find((y) => sameYarn(y, next));
    must(!twin, "yarn_taken", twin && yarnName(twin));
    if (!sameName(old.color, next.color)) mustBeNewColor(others, next, p.new_name === true);
    tx.update("yarns", old, patch);
    const changes = YARN_COLOR.filter((field) => old[field] !== next[field]).map((field) => ({
      field,
      from: old[field],
      to: next[field],
    }));
    return { name: yarnName(next), changes };
  },
  /** Убирает цвет из списка. Купленные мотки и закупки остаются. */
  async "color.remove"(tx, p) {
    const old = await tx.get("yarns", p.id);
    must(!old.removed, "not_found");
    await forgetYarn(tx, old);
    return { name: yarnName(old) };
  },
} satisfies ActionGroup;
