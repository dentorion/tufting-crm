import {
  Archive as ArchiveIcon,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Download,
  History as HistoryIcon,
  type LucideIcon,
  Settings as SettingsIcon,
  Upload,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { Button, Card, IconTile, Muted, PageTitle } from "../../ui";
import { Archive } from "./Archive";
import { Export, Import, Reports } from "./Drafts";
import { History } from "./History";
import { Settings } from "./settings/Settings";

/** Подразделы по порядку. Новый подраздел: строка здесь и две надписи more.* в словаре. */
const sections = {
  history: { icon: HistoryIcon, Page: History },
  archive: { icon: ArchiveIcon, Page: Archive },
  reports: { icon: ChartColumn, Page: Reports },
  import: { icon: Upload, Page: Import },
  export: { icon: Download, Page: Export },
  settings: { icon: SettingsIcon, Page: Settings },
} satisfies Record<string, { icon: LucideIcon; Page: ComponentType<{ path: string[] }> }>;
type Section = keyof typeof sections;
export const isMoreSection = (name = ""): name is Section => Object.hasOwn(sections, name);

/** Раздел «Ещё»: кто работает и список подразделов. Подраздел открывается по адресу #more/<имя>.
 *  path: остаток адреса, по нему подраздел открывает свои экраны. */
type MoreProps = { section?: string; path: string[]; onChangeUser: () => void };
export function More({ section, path, onChangeUser }: MoreProps) {
  const { me } = useApp();
  if (isMoreSection(section)) return <SectionPage name={section} path={path} />;
  return (
    <div className="space-y-4">
      <Card className="flex items-center justify-between">
        <div>
          <Muted>{t("more.user")}</Muted>
          {me.name}
        </div>
        <Button icon={UserRound} onClick={onChangeUser}>
          {t("who.change")}
        </Button>
      </Card>
      <nav className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(sections) as Section[]).map((k) => (
          <a
            key={k}
            href={`#more/${k}`}
            className="flex min-h-20 items-center gap-4 rounded-3xl border border-line bg-surface p-4 transition hover:border-muted active:scale-[.98] sm:p-5"
          >
            <IconTile icon={sections[k].icon} tone="accent" />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold leading-tight">{t(`more.${k}`)}</span>
              <span className="block text-sm text-muted">{t(`more.${k}.hint`)}</span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
          </a>
        ))}
      </nav>
    </div>
  );
}

function SectionPage({ name, path }: { name: Section; path: string[] }) {
  const { icon, Page } = sections[name];
  return (
    <div className="space-y-4">
      {/* На телефоне внутренний экран подраздела возвращает на шаг назад, на компьютере всё видно сразу. */}
      {path.length > 0 && (
        <BackLink
          href={["#more", name, ...path.slice(0, -1)].join("/")}
          label={t(path.length > 1 ? "back" : `more.${name}`)}
          className="lg:hidden"
        />
      )}
      <BackLink href="#more" label={t("more.back")} className={path.length ? "max-lg:hidden" : ""} />
      <PageTitle icon={icon}>{t(`more.${name}`)}</PageTitle>
      <Page path={path} />
    </div>
  );
}

const BackLink = ({ href, label, className }: { href: string; label: string; className: string }) => (
  <a
    href={href}
    className={`-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-medium text-accent ${className}`}
  >
    <ChevronLeft aria-hidden className="size-5" />
    {label}
  </a>
);
