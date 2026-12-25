import { ChevronRight, CircleUserRound, Clock, ListChecks, type LucideIcon, Megaphone, Spool } from "lucide-react";
import type { ComponentType } from "react";
import type { State } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { Muted } from "../../../ui";
import { IconPicker } from "./IconPicker";
import { Platforms } from "./Platforms";
import { Statuses } from "./Statuses";
import { YarnCatalog } from "./YarnCatalog";
import { Zone } from "./Zone";

export type SectionProps = {
  /** Часть адреса после раздела: у пряжи это выбранная фирма. */
  item?: string;
};
type Section = { icon: LucideIcon; Page: ComponentType<SectionProps>; count?: (s: State) => number };
/** Разделы по порядку. Новый раздел: строка здесь и надписи set.<имя>.title и set.<имя>.hint. */
const sections = {
  zone: { icon: Clock, Page: Zone },
  icon: { icon: CircleUserRound, Page: IconPicker },
  platform: { icon: Megaphone, Page: Platforms, count: (s) => s.platforms.filter((p) => !p.removed).length },
  status: { icon: ListChecks, Page: Statuses, count: (s) => s.statuses.length },
  yarn: { icon: Spool, Page: YarnCatalog, count: (s) => s.brands.length },
} satisfies Record<string, Section>;
type Name = keyof typeof sections;

/** На компьютере слева разделы, справа выбранный. На телефоне сначала список, потом экран раздела. */
export function Settings({ path: [name = "", item] }: { path: string[] }) {
  const { s } = useApp();
  const chosen = Object.hasOwn(sections, name),
    current = chosen ? (name as Name) : "zone";
  const { Page } = sections[current];
  return (
    <div className="max-w-4xl overflow-hidden rounded-3xl border border-line bg-surface lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <nav
        aria-label={t("more.settings")}
        className={`p-2 lg:block lg:space-y-1 lg:border-r lg:border-line lg:p-3 ${chosen ? "hidden" : ""}`}
      >
        {(Object.keys(sections) as Name[]).map((k) => {
          const { icon: Icon, count }: Section = sections[k];
          return (
            <a
              key={k}
              href={`#more/settings/${k}`}
              aria-current={k === current ? "true" : undefined}
              className="flex min-h-14 items-center gap-3 rounded-2xl px-3 font-medium transition hover:bg-raised lg:min-h-11 lg:rounded-xl lg:aria-[current]:bg-accent/12 lg:aria-[current]:text-accent"
            >
              <Icon aria-hidden className="size-5 shrink-0 text-accent lg:text-current" />
              <span className="min-w-0 flex-1">{t(`set.${k}.title`)}</span>
              {count && <span className="text-sm font-normal text-muted">{count(s)}</span>}
              <ChevronRight aria-hidden className="size-4 shrink-0 text-muted lg:hidden" />
            </a>
          );
        })}
      </nav>
      <section className={`p-4 lg:block lg:p-6 ${chosen ? "" : "hidden"}`}>
        <h2 className="text-lg font-semibold leading-tight">{t(`set.${current}.title`)}</h2>
        <div className="mb-3 mt-1">
          <Muted>{t(`set.${current}.hint`)}</Muted>
        </div>
        <Page item={item} />
      </section>
    </div>
  );
}
