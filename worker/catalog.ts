// Справочник фирм и моделей пряжи. У самой пряжи записаны названия, справочник только подсказывает их.
import type { Brand, Yarn, YarnModel } from "../shared/types";
import type { Tx } from "./tx";

/** Одинаковы ли названия для человека. SQLite не умеет сравнивать кириллицу без учёта регистра, поэтому здесь. */
export const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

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
