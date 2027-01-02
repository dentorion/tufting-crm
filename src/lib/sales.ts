// Подписи продажи: одинаковы у проданного ковра и в списке возвратов.
import type { Sale, State } from "../../shared/types";
import { t } from "../i18n";
import { zl } from "./format";

export const platformName = (s: State, x: Sale) => s.platforms.find((p) => p.id === x.platform)?.name;
/** Комиссия, доставка и комментарий одной строкой. Пустое пропускаем. */
export const saleCosts = (x: Sale) =>
  [
    x.fee !== null && t("sale.feeLine", { p: zl(x.fee) }),
    x.shipping !== null && t("sale.shippingLine", { p: zl(x.shipping) }),
    x.comment,
  ]
    .filter(Boolean)
    .join(" · ");
