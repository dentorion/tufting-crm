import { Calculator } from "lucide-react";
import { yearBefore } from "../../../shared/days";
import { RUG_KINDS } from "../../../shared/domain";
import { rugCost } from "../../../shared/norms";
import { averagePrice } from "../../../shared/prices";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today, zl } from "../../lib/format";
import { blockColor } from "../../lib/icons";
import { links } from "../../lib/links";
import { Card, KindIcon, Muted, NotCounted, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";

/** Обычный прочерк: считаем, но покупок за это время не было. */
const price = (grosz: number | null) => (grosz === null ? "—" : zl(grosz));

/** Средние цены из закупок. Каждая строка ведёт к закупкам своего материала. */
export function MaterialCosts({ className }: { className: string }) {
  const { s } = useApp();
  const to = today(),
    from = yearBefore(to),
    rug = rugCost(s, to);
  return (
    <Card className={className}>
      <Title icon={Calculator} color={blockColor.costs}>
        {t("home.cost")}
      </Title>
      <div className="@container mt-3">
        {/* В узкой карточке название встаёт над своими числами: в одну строку они не помещаются. */}
        <table className="w-full text-[13px] @max-[20rem]:block @max-[20rem]:*:block sm:text-sm">
          <thead>
            <tr className={`${ROW} text-right align-bottom text-xs text-muted`}>
              <th className={`pb-2 text-left font-normal ${NAME}`}>{t("f.material")}</th>
              <th className="pb-2 pl-2 font-normal">{t("home.costAll")}</th>
              <th className="pb-2 pl-2 font-normal">{t("home.costYear")}</th>
              <th className="pb-2 pl-2 font-normal">{t("home.costRug")}</th>
              <td className={ARROW} />
            </tr>
          </thead>
          <tbody>
            {RUG_KINDS.map((kind) => {
              const cost = rug.of[kind];
              return (
                <tr key={kind} className={`${ROW} group relative border-t border-line text-right hover:bg-raised`}>
                  <th className={`py-1.5 text-left font-medium leading-tight ${NAME}`}>
                    {/* Ссылка в первой ячейке растянута на всю строку. */}
                    <a
                      href={links.purchases(kind)}
                      className="flex items-center gap-2.5 outline-none! after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent"
                    >
                      <KindIcon kind={kind} className="hidden size-4 @md:block" />
                      <span>
                        {t(`kind.${kind}`)}
                        <span className="block text-xs font-normal text-muted">
                          {t("home.costPer", { u: t(`prices.per.${kind}`) })}
                        </span>
                      </span>
                    </a>
                  </th>
                  <td className="whitespace-nowrap py-1.5 pl-2">{price(averagePrice(s, kind, { to }))}</td>
                  <td className="whitespace-nowrap py-1.5 pl-2 text-muted">
                    {price(averagePrice(s, kind, { from, to }))}
                  </td>
                  <td className="whitespace-nowrap py-1.5 pl-2 font-semibold">
                    {cost === null ? <NotCounted href={links.norms} /> : zl(cost)}
                  </td>
                  <td className={ARROW}>
                    <LinkArrow className="size-4" />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className={`${ROW} group relative border-t border-line text-right font-semibold hover:bg-raised`}>
              <th colSpan={3} className="py-2.5 text-left font-semibold @max-[20rem]:col-span-2">
                <a
                  href={links.norms}
                  className="outline-none! after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent"
                >
                  {t("home.costTotal")}
                </a>
              </th>
              <td className="whitespace-nowrap py-2.5 pl-2">
                {rug.total === null ? <NotCounted /> : `≈ ${zl(rug.total)}`}
              </td>
              <td className={ARROW}>
                <LinkArrow className="size-4" />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-3">
        <Muted>{t("home.costNote")}</Muted>
      </div>
    </Card>
  );
}
const ROW = "@max-[20rem]:grid @max-[20rem]:grid-cols-3";
const NAME = "@max-[20rem]:col-span-3";
/** Стрелка нужна там, где есть мышь и место. */
const ARROW = "hidden w-6 pl-2 @md:table-cell";
