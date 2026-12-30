import { Calculator } from "lucide-react";
import { t } from "../../i18n";
import { zl } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { links } from "../../lib/links";
import { Card, Title } from "../../ui";
import { LinkArrow } from "./LinkCard";
import { sample } from "./sample";

/** Каждая строка ведёт к закупкам своего материала. */
export function MaterialCosts({ className }: { className: string }) {
  return (
    <Card className={className}>
      <Title icon={Calculator}>{t("home.cost")}</Title>
      <table className="mt-3 w-full text-[13px] sm:text-sm">
        <thead>
          <tr className="text-right align-bottom text-xs text-muted">
            <th className="text-left font-normal">{t("f.material")}</th>
            <th className="pb-2 pl-2 font-normal">{t("home.costUnit")}</th>
            <th className="pb-2 pl-2 font-normal">{t("home.costCanvas")}</th>
            <td />
          </tr>
        </thead>
        <tbody>
          {sample.cost.map((c) => {
            const Icon = kindIcon[c.kind];
            return (
              <tr key={c.kind} className="group relative h-11 border-t border-line text-right hover:bg-raised">
                <th className="py-1.5 text-left font-medium">
                  {/* Ссылка в первой ячейке растянута на всю строку. */}
                  <a
                    href={links.purchases(c.kind)}
                    className="flex items-center gap-2.5 outline-none! after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-accent"
                  >
                    <Icon aria-hidden className="hidden size-4 shrink-0 text-muted sm:block" />
                    {t(`kind.${c.kind}`)}
                  </a>
                </th>
                <td className="whitespace-nowrap pl-2 text-muted">{zl(c.unit)}</td>
                <td className="whitespace-nowrap pl-2 font-semibold">{zl(c.canvas)}</td>
                <td className="w-6 pl-2">
                  <LinkArrow className="size-4" />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
