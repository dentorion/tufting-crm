// Расход ковра, указанный без списания: строки с ценами и итог.
import { fullSum } from "../../shared/norms";
import type { RugKind } from "../../shared/domain";
import type { Rug, State } from "../../shared/types";
import { priceLine, usageKind } from "../../shared/usage";
import { yarnTitle } from "../../shared/yarn";
import { t } from "../i18n";
import { listOf, today } from "./format";

/** Чего нет в себестоимости: «ткани и палочек». */
export const missingNames = (missing: RugKind[]) => listOf(missing.map((kind) => t(`cost.no.${kind}`)));

/** canPrice: при записи цены не было, а теперь закупка есть. Закрепится при следующем сохранении.
 *  total: null, если цену хотя бы одной строки не знаем. */
export function ownUsage(s: State, rug: Rug) {
  const lines = s.rug_usage
    .filter((x) => x.rug_id === rug.id)
    .map((x) => {
      const kind = usageKind(x),
        yarn = s.yarns.find((y) => y.id === x.yarn_id);
      return {
        ...{ ...x, use: kind, yarn, name: yarn ? yarnTitle(yarn) : t(`kind.${kind}`) },
        canPrice: x.cost === null && priceLine(s, [], x, today()).cost !== null,
      };
    });
  return { lines, total: fullSum(lines.map((x) => x.cost)) };
}
