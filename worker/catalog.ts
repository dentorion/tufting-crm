// Справочник фирм и моделей пряжи. У самой пряжи записаны названия, справочник только подсказывает их.
import type { Brand, Minimum, PurchaseItem, SkeinRow, Yarn, YarnModel } from "../shared/types";
import { sameName, sameYarn } from "../shared/yarn";
import { must } from "./errors";
import type { Tx } from "./tx";

export const allBrands = async (tx: Tx) => (await tx.db.prepare("SELECT * FROM brands").all<Brand>()).results;
export const modelsOf = async (tx: Tx, brandId: string) =>
  (await tx.db.prepare("SELECT * FROM models WHERE brand_id = ?").bind(brandId).all<YarnModel>()).results;

type Names = Pick<Yarn, "brand" | "model">;
/** Добавляет новую фирму и модель в справочник. Отдаёт их в том написании, которое там уже есть. */
export async function catalogued(tx: Tx, { brand, model }: Names): Promise<Names> {
  const known = (await allBrands(tx)).find((b) => sameName(b.name, brand));
  const brand_id = known?.id ?? tx.insert("brands", { name: brand });
  const knownModel = known && (await modelsOf(tx, known.id)).find((m) => sameName(m.name, model));
  if (!knownModel) tx.insert("models", { brand_id, name: model });
  return { brand: known?.name ?? brand, model: knownModel?.name ?? model };
}

export const allYarns = async (tx: Tx) =>
  (await tx.db.prepare("SELECT * FROM yarns ORDER BY rowid").all<Yarn>()).results;

/** Другая пряжа, с которой совпадёт эта после правки. Соединяем их, только если человек это подтвердил. */
export function twinOf(yarns: Yarn[], changed: Yarn, isConfirmed: boolean): Yarn | undefined {
  const twin = yarns.find((y) => y.id !== changed.id && sameYarn(y, changed));
  must(!twin || isConfirmed, "yarn_merge");
  return twin;
}

/** Переносит мотки, закупки и минимум с from на to и убирает from. Списания идут следом за мотками.
 *  Вызывать последним: отмена идёт с конца, и пряжа должна вернуться раньше того, что на неё ссылается. */
export async function mergeYarn(tx: Tx, from: Yarn, to: Yarn) {
  const linked = async <T>(table: "skeins" | "purchase_items" | "minimums", id: string) =>
    (await tx.db.prepare(`SELECT * FROM ${table} WHERE yarn_id = ?`).bind(id).all<T>()).results;
  const moved = { yarn_id: to.id };
  for (const s of await linked<SkeinRow>("skeins", from.id)) tx.update("skeins", s, moved);
  for (const i of await linked<PurchaseItem>("purchase_items", from.id)) tx.update("purchase_items", i, moved);
  const [mine] = await linked<Minimum>("minimums", from.id),
    [other] = await linked<Minimum>("minimums", to.id);
  // Минимум у пряжи один: остаётся больший.
  if (mine && other) await tx.remove("minimums", mine.min_qty > other.min_qty ? other.id : mine.id);
  if (mine && (!other || mine.min_qty > other.min_qty)) tx.update("minimums", mine, moved);
  await tx.remove("yarns", from.id);
}
