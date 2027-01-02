// Файл «Закупки»: добавляются закупки, которых ещё нет. Имеющиеся не меняются.
import { isWeighed, KINDS, MATERIAL_KINDS, MAX_LENGTH, SHOP_PLATFORMS } from "../../shared/domain";
import { fromPacks, fromZloty, TABLES } from "../../shared/exchange";
import { sameName } from "../../shared/names";
import type { MaterialRow, PurchaseItem, PurchaseRow, Shop, Yarn } from "../../shared/types";
import { sameYarn } from "../../shared/yarn";
import { AppError } from "../errors";
import { date, hexColor, type Input, int, oneOf, optionalText, optionalTitle, title } from "../input";
import type { Tx } from "../tx";
import { broken, isRecord, isWebLink } from "./file";

/** Список из файла. read проверяет одну запись, а мы добавляем к ошибке её место. */
function listOf<T>(v: unknown, name: string, read: (x: Input, i: number) => T): T[] {
  if (!Array.isArray(v)) return broken(`«${name}»`);
  return v.map((x: unknown, i) => {
    const where = `«${name}», ${isRecord(x) && typeof x.date === "string" ? x.date : `запись ${i + 1}`}`;
    if (!isRecord(x)) return broken(where);
    try {
      return read(x, i);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      return broken(e.code === "import_broken" ? `${where}, ${e.subject}` : where);
    }
  });
}
const id = (v: unknown) => (typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : broken("id"));
/** Ссылка на запись этого же файла. */
function link(v: unknown, list: { id: string }[], name: string): string | null {
  if (v == null) return null;
  return list.some((x) => x.id === v) ? (v as string) : broken(`нет записи «${name}»`);
}
function mustBeUnique(list: { id: string }[], name: string) {
  if (new Set(list.map((x) => x.id)).size !== list.length) broken(`«${name}», поле id`);
}

type FilePurchase = PurchaseRow & { items: PurchaseItem[] };
export function readPurchases(doc: Input) {
  const shops = listOf(doc.shops, TABLES.shops, (x): Shop => {
    const url = optionalText(x.url, MAX_LENGTH.url);
    return {
      id: id(x.id),
      name: title(x.name, MAX_LENGTH.name),
      platform: oneOf(x.platform, SHOP_PLATFORMS),
      url: !url || isWebLink(url) ? url : broken("url"),
      kinds: KINDS.filter((k) => Array.isArray(x.kinds) && x.kinds.includes(k)).join(","),
      comment: optionalText(x.comment, MAX_LENGTH.comment),
      removed: x.isInList === false ? 1 : 0,
    };
  });
  const yarns = listOf(doc.yarns, TABLES.yarns, (x): Yarn => ({
    id: id(x.id),
    brand: title(x.brand, MAX_LENGTH.name),
    model: title(x.model, MAX_LENGTH.name),
    color: title(x.color, MAX_LENGTH.name),
    color_name: optionalTitle(x.colorName, MAX_LENGTH.name),
    hex: hexColor(x.colorHex),
    skein_g: int(x.skeinGrams, 1),
    skein_m: int(x.skeinMeters, 0),
    removed: x.isInCatalog === false ? 1 : 0,
  }));
  const materials = listOf(doc.materials, TABLES.materials, (x): MaterialRow => ({
    id: id(x.id),
    kind: oneOf(x.kind, MATERIAL_KINDS),
    name: title(x.name, MAX_LENGTH.name),
    service: x.kind === "tool" && x.isService === true ? 1 : 0,
  }));
  const purchases = listOf(doc.purchases, TABLES.purchases, (p): FilePurchase => {
    const purchase_id = id(p.id);
    return {
      id: purchase_id,
      bought_on: date(p.date),
      shop_id: link(p.shopId, shops, TABLES.shops),
      off_stock: p.addedToStock === false ? 1 : 0,
      comment: optionalText(p.comment, MAX_LENGTH.comment),
      items: listOf(p.items, "товары", (i) => {
        const yarn_id = link(i.yarnId, yarns, TABLES.yarns),
          material_id = link(i.materialId, materials, TABLES.materials),
          kind = yarn_id ? "yarn" : materials.find((m) => m.id === material_id)?.kind;
        if (!kind || (yarn_id && material_id)) return broken("товар не указан");
        const pack = isWeighed(kind) ? int(i.packGrams, 1) : null;
        return {
          ...{ id: id(i.id), purchase_id, yarn_id, material_id },
          qty: int(fromPacks(kind, Number(i.quantity)), 1),
          total: int(fromZloty(Number(i.total)), 0),
          can_g: kind === "glue" ? pack : null,
          skein_g: kind === "yarn" ? pack : null,
        };
      }),
    };
  });
  mustBeUnique(shops, TABLES.shops);
  mustBeUnique(yarns, TABLES.yarns);
  mustBeUnique(materials, TABLES.materials);
  mustBeUnique(purchases, TABLES.purchases);
  mustBeUnique(
    purchases.flatMap((p) => p.items),
    TABLES.purchase_items,
  );
  return { shops, yarns, materials, purchases };
}

/** Записывает закупки, которых ещё нет. На склад они не приходят: мотков и банок в таком файле нет.
 *  Возвращает, сколько добавлено. */
export async function addPurchases(tx: Tx, doc: Input): Promise<number> {
  const file = readPurchases(doc),
    known = new Set((await tx.all("purchases")).map((p) => p.id)),
    added = file.purchases.filter((p) => !known.has(p.id));
  const [shops, yarns, materials, brands, models] = await Promise.all([
    tx.all("shops"),
    tx.all("yarns"),
    tx.all("materials"),
    tx.all("brands"),
    tx.all("models"),
  ]);
  /** Та же запись по номеру или по названию, а если её нет, новая. */
  const own = <T extends { id: string }>(
    list: T[],
    row: T,
    isSame: (x: T) => boolean,
    add: (row: T) => void,
  ): string => {
    const found = list.find((x) => x.id === row.id) ?? list.find(isSame);
    if (found) return found.id;
    add(row);
    list.push(row);
    return row.id;
  };
  const shopId = (row: Shop) =>
    own(
      shops,
      row,
      (x) => sameName(x.name, row.name) && x.platform === row.platform,
      (x) => tx.insert("shops", x),
    );
  const materialId = (row: MaterialRow) =>
    own(
      materials,
      row,
      (x) => x.kind === row.kind && !!x.service === !!row.service && (!!row.service || sameName(x.name, row.name)),
      (x) => tx.insert("materials", x),
    );
  const yarnId = (row: Yarn) =>
    own(
      yarns,
      row,
      (x) => sameYarn(x, row),
      (y) => {
        tx.insert("yarns", y);
        const brand_id = own(
          brands,
          { id: crypto.randomUUID(), name: y.brand },
          (b) => sameName(b.name, y.brand),
          (b) => tx.insert("brands", b),
        );
        const model = { id: crypto.randomUUID(), brand_id, name: y.model };
        own(
          models,
          model,
          (m) => m.brand_id === brand_id && sameName(m.name, y.model),
          (m) => tx.insert("models", m),
        );
      },
    );
  const find = <T extends { id: string }>(list: T[], id: string | null) => list.find((x) => x.id === id);
  for (const { items, ...p } of added) {
    const shop = find(file.shops, p.shop_id);
    tx.insert("purchases", { ...p, shop_id: shop ? shopId(shop) : null, off_stock: 1 });
    for (const i of items) {
      const yarn = find(file.yarns, i.yarn_id),
        material = find(file.materials, i.material_id);
      tx.insert("purchase_items", {
        ...i,
        yarn_id: yarn ? yarnId(yarn) : null,
        material_id: material ? materialId(material) : null,
      });
    }
  }
  return added.length;
}
