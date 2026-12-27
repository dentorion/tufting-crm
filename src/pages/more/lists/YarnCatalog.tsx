import { ChevronRight } from "lucide-react";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { links } from "../../../lib/links";
import { Muted } from "../../../ui";
import { AddRow, EditableRow, Rows } from "./rows";

/** Фирмы и модели пряжи. На компьютере рядом, на телефоне модели открываются по нажатию на фирму. */
export function YarnCatalog({ path: [item] }: { path: string[] }) {
  const { s } = useApp();
  const chosen = s.brands.find((b) => b.id === item),
    brand = chosen ?? s.brands[0];
  const modelsOf = (brandId: string) => s.models.filter((m) => m.brand_id === brandId);
  return (
    <div className="lg:grid lg:grid-cols-2 lg:gap-6">
      <div className={`lg:block ${chosen ? "hidden" : ""}`}>
        <Heading text={t("yarn.brands")} />
        <Rows>
          {s.brands.map((b) => (
            <li key={b.id}>
              <EditableRow kind="brand" item={b}>
                <a
                  href={links.yarnBrand(b.id)}
                  aria-current={b === brand ? "true" : undefined}
                  className="flex min-h-11 items-center gap-2 lg:aria-[current]:font-semibold lg:aria-[current]:text-accent"
                >
                  <span className="min-w-0 break-words">{b.name}</span>
                  <span className="text-sm font-normal text-muted">{modelsOf(b.id).length}</span>
                  <ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-muted" />
                </a>
              </EditableRow>
            </li>
          ))}
        </Rows>
        <AddRow compact kind="brand" />
      </div>
      {brand && (
        <div className={`lg:block ${chosen ? "" : "hidden"}`}>
          <Heading text={t("yarn.modelsOf", { name: brand.name })} />
          <Rows>
            {modelsOf(brand.id).map((m) => (
              <li key={m.id}>
                <EditableRow kind="model" item={m} />
              </li>
            ))}
          </Rows>
          <AddRow compact key={brand.id} kind="model" extra={{ brand_id: brand.id }} />
        </div>
      )}
    </div>
  );
}

const Heading = ({ text }: { text: string }) => (
  <h3 className="pb-2">
    <Muted>{text}</Muted>
  </h3>
);
