import type { Kind } from "./domain";
import type { Material } from "./types";

type Link = { material_id: string | null };
/** Вид товара по ссылке из закупки или списания. Нет материала: это пряжа. Список материалов просматриваем один раз. */
export function kindFinder(materials: Pick<Material, "id" | "kind">[]): (link: Link) => Kind {
  const kinds = new Map(materials.map((m) => [m.id, m.kind]));
  return ({ material_id }) => (material_id ? kinds.get(material_id)! : "yarn");
}
