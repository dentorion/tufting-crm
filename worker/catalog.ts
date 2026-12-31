// Справочник фирм и моделей пряжи. У самой пряжи записаны названия, справочник только подсказывает их.
import { isSimilarName, sameName } from "../shared/names";
import type { Yarn } from "../shared/types";
import { joinLines } from "../shared/usage";
import { sameYarn, yarnName } from "../shared/yarn";
import { must } from "./errors";
import type { Tx } from "./tx";

/** Похожее название уже есть, например «030» и «30». Второе заводим, только если человек это подтвердил. */
export function mustDiffer(name: string, known: string[], isConfirmed: boolean) {
  const similar = isConfirmed ? undefined : known.find((x) => isSimilarName(x, name));
  must(!similar, "similar_name", similar);
}

type Names = Pick<Yarn, "brand" | "model">;
/** Добавляет новую фирму и модель в справочник. Отдаёт их в том написании, которое ввели первым:
 *  из справочника, а если оттуда название убрали, то у купленной пряжи. */
export async function catalogued(tx: Tx, { brand, model }: Names, isConfirmed: boolean): Promise<Names> {
  const brands = await tx.all("brands"),
    known = brands.find((b) => sameName(b.name, brand)),
    yarns = await tx.all("yarns"),
    ofBrand = yarns.filter((y) => sameName(y.brand, brand));
  const brandName = known?.name ?? ofBrand[0]?.brand ?? brand;
  if (!known && !ofBrand.length)
    mustDiffer(brand, [...brands.map((b) => b.name), ...yarns.map((y) => y.brand)], isConfirmed);

  const models = known ? await tx.all("models", { brand_id: known.id }) : [],
    knownModel = models.find((m) => sameName(m.name, model)),
    bought = ofBrand.find((y) => sameName(y.model, model));
  const modelName = knownModel?.name ?? bought?.model ?? model;
  if (!knownModel && !bought)
    mustDiffer(model, [...models.map((m) => m.name), ...ofBrand.map((y) => y.model)], isConfirmed);

  const brand_id = known?.id ?? tx.insert("brands", { name: brandName });
  if (!knownModel) tx.insert("models", { brand_id, name: modelName });
  return { brand: brandName, model: modelName };
}

/** Цвет той же модели, который легко спутать с новым. Без подтверждения второй не заводим. */
export function mustBeNewColor(yarns: Yarn[], added: Pick<Yarn, "brand" | "model" | "color">, isConfirmed: boolean) {
  const similar = yarns.find(
    (y) => sameYarn({ ...y, color: "" }, { ...added, color: "" }) && isSimilarName(y.color, added.color),
  );
  must(!similar || isConfirmed, "similar_name", similar && yarnName(similar));
}

/** Другая пряжа, с которой совпадёт эта после правки. Соединяем их, только если человек это подтвердил. */
export function twinOf(yarns: Yarn[], changed: Yarn, isConfirmed: boolean): Yarn | undefined {
  const twin = yarns.find((y) => y.id !== changed.id && sameYarn(y, changed));
  must(!twin || isConfirmed, "yarn_merge");
  return twin;
}

/** Переносит мотки, закупки, минимум и расход ковров с from на to и убирает from. Списания идут следом за мотками.
 *  Вызывать последним: отмена идёт с конца, и пряжа должна вернуться раньше того, что на неё ссылается. */
export async function mergeYarn(tx: Tx, from: Yarn, to: Yarn) {
  const mine = { yarn_id: from.id },
    moved = { yarn_id: to.id };
  for (const s of await tx.all("skeins", mine)) tx.update("skeins", s, moved);
  for (const i of await tx.all("purchase_items", mine)) tx.update("purchase_items", i, moved);
  for (const u of await tx.all("rug_usage", mine)) {
    const [same] = await tx.all("rug_usage", { ...moved, rug_id: u.rug_id });
    if (same) {
      tx.update("rug_usage", same, joinLines(same, u));
      await tx.remove("rug_usage", u.id);
    } else tx.update("rug_usage", u, moved);
  }
  const [rule] = await tx.all("minimums", mine),
    [other] = await tx.all("minimums", moved);
  // Минимум у пряжи один: остаётся больший.
  if (rule && other) await tx.remove("minimums", rule.min_qty > other.min_qty ? other.id : rule.id);
  if (rule && (!other || rule.min_qty > other.min_qty)) tx.update("minimums", rule, moved);
  if (to.removed && !from.removed) tx.update("yarns", to, { removed: 0 });
  await tx.remove("yarns", from.id);
}

/** Убирает пряжу из списка. На которую ссылаются закупки, мотки, план или расход ковра, та остаётся в базе скрытой. */
export async function forgetYarn(tx: Tx, yarn: Yarn) {
  const isUsed = await tx.exists(
    `SELECT 1 FROM purchase_items WHERE yarn_id = ?1 UNION ALL SELECT 1 FROM skeins WHERE yarn_id = ?1
     UNION ALL SELECT 1 FROM minimums WHERE yarn_id = ?1 UNION ALL SELECT 1 FROM rug_usage WHERE yarn_id = ?1`,
    yarn.id,
  );
  if (isUsed) tx.update("yarns", yarn, { removed: 1 });
  else await tx.remove("yarns", yarn.id);
}
