import {
  Archive as ArchiveIcon,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  History as HistoryIcon,
  ListChecks,
  type LucideIcon,
  Megaphone,
  Spool,
  Store,
  Upload,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";
import type { State } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { links, rugView } from "../../lib/links";
import { Button, Card, IconTile, Muted, PageTitle, UserIcon } from "../../ui";
import { Archive } from "./Archive";
import { Export } from "./Export";
import { History } from "./History";
import { Import } from "./Import";
import { IconPicker } from "./IconPicker";
import { PalettePicker } from "./PalettePicker";
import { Platforms } from "./lists/Platforms";
import { Shops } from "./lists/Shops";
import { Statuses } from "./lists/Statuses";
import { YarnCatalog } from "./lists/YarnCatalog";
import { Reports } from "./Reports";
import { Zone } from "./Zone";

type Section = {
  icon: LucideIcon;
  Page: ComponentType<{ path: string[] }>;
  /** Рисовать на одной карточке: у подразделов со списком своих карточек нет. */
  card?: boolean;
  /** Подсказка над списком в карточке. */
  note?: Key;
  /** Куда вернуться, если сюда пришли не из «Ещё». */
  backTo?: (s: State, path: string[]) => string | undefined;
  /** Внутренние экраны рисуют стрелку назад сами. Верхняя ссылка тогда всегда ведёт в «Ещё». */
  ownBack?: boolean;
};
/** В архив пришли от ковра на складе: назад в его список. */
function toRugList(s: State, [, rugId]: string[]) {
  const rug = s.rugs.find((r) => r.id === rugId),
    view = rug && rugView(rug);
  return view && links.rugs(view, rug.id);
}

/** Подразделы по группам. Новый подраздел: строка здесь и две надписи more.* в словаре. */
const groups = {
  records: {
    history: { icon: HistoryIcon, Page: History },
    archive: { icon: ArchiveIcon, Page: Archive, backTo: toRugList },
    reports: { icon: ChartColumn, Page: Reports },
  },
  lists: {
    shops: { icon: Store, Page: Shops, card: true },
    platforms: { icon: Megaphone, Page: Platforms, card: true, note: "set.platform.hint" },
    statuses: { icon: ListChecks, Page: Statuses, card: true, note: "set.status.hint" },
    yarn: { icon: Spool, Page: YarnCatalog, card: true, note: "set.yarn.hint", ownBack: true },
  },
  data: {
    import: { icon: Upload, Page: Import },
    export: { icon: Download, Page: Export },
    zone: { icon: Clock, Page: Zone, card: true, note: "set.zone.hint" },
  },
} satisfies Record<string, Record<string, Section>>;
type Group = keyof typeof groups;
const sections = { ...groups.records, ...groups.lists, ...groups.data };
type Name = keyof typeof sections;
export const isMoreSection = (name = ""): name is Name => Object.hasOwn(sections, name);

/** Раздел «Ещё»: кто работает и подразделы. Подраздел открывается по адресу #more/<имя>.
 *  path: остаток адреса, по нему подраздел открывает свои экраны. */
type MoreProps = { section?: string; path: string[]; onChangeUser: () => void };
export function More({ section, path, onChangeUser }: MoreProps) {
  if (isMoreSection(section)) return <SectionPage name={section} path={path} />;
  return (
    <div className="space-y-6">
      <Me onChangeUser={onChangeUser} />
      <PalettePicker />
      {(Object.keys(groups) as Group[]).map((group) => (
        <GroupLinks key={group} group={group} />
      ))}
    </div>
  );
}

/** Кто работает и его иконка. */
function Me({ onChangeUser }: { onChangeUser: () => void }) {
  const { me } = useApp();
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-1 basis-60 items-center gap-4">
        <UserIcon icon={me.icon} className="size-14" />
        <div className="min-w-0">
          <Muted>{t("more.user")}</Muted>
          <div className="break-words text-lg font-semibold leading-tight">{me.name}</div>
        </div>
      </div>
      <div className="max-sm:w-full">
        <IconPicker />
      </div>
      <Button icon={UserRound} className="max-sm:w-full" onClick={onChangeUser}>
        {t("who.change")}
      </Button>
    </Card>
  );
}

/** Число колонок подобрано под число подразделов, чтобы в ряду не оставалось пустого места. */
const columns: Record<number, string> = {
  3: "@half:grid-cols-3",
  4: "@half:grid-cols-2 @wide:grid-cols-4",
};
function GroupLinks({ group }: { group: Group }) {
  const names = Object.keys(groups[group]) as Name[];
  return (
    <nav aria-label={t(`more.group.${group}`)}>
      <h2 className="mb-3 px-1 text-[21px] font-medium leading-tight text-muted">{t(`more.group.${group}`)}</h2>
      <div className={`grid gap-3 ${columns[names.length]}`}>
        {names.map((name) => (
          <a
            key={name}
            href={`#more/${name}`}
            className="flex items-center gap-4 rounded-3xl border border-line bg-surface p-4 transition hover:border-muted active:scale-[.98] @half:items-start @half:gap-3"
          >
            <IconTile icon={sections[name].icon} tone="accent" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold leading-tight @half:flex @half:min-h-9 @half:items-center">
                {t(`more.${name}`)}
              </span>
              <span className="block text-sm text-muted">{t(`more.${name}.hint`)}</span>
            </span>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted @half:hidden" />
          </a>
        ))}
      </div>
    </nav>
  );
}

function SectionPage({ name, path }: { name: Name; path: string[] }) {
  const { s } = useApp();
  const { icon, Page, card, note, backTo, ownBack }: Section = sections[name];
  const back = backTo?.(s, path);
  return (
    <div className="space-y-4">
      {back ? <BackLink href={back} label={t("back")} /> : <SectionBack name={name} path={ownBack ? [] : path} />}
      <PageTitle icon={icon}>{t(`more.${name}`)}</PageTitle>
      {card ? (
        <Card className="max-w-3xl">
          {note && (
            <div className="mb-3">
              <Muted>{t(note)}</Muted>
            </div>
          )}
          <Page path={path} />
        </Card>
      ) : (
        <Page path={path} />
      )}
    </div>
  );
}

function SectionBack({ name, path }: { name: Name; path: string[] }) {
  return (
    <>
      {/* На телефоне внутренний экран подраздела возвращает на шаг назад, на компьютере всё видно сразу. */}
      {path.length > 0 && (
        <BackLink
          href={["#more", name, ...path.slice(0, -1)].join("/")}
          label={t(path.length > 1 ? "back" : `more.${name}`)}
          className="lg:hidden"
        />
      )}
      <BackLink href="#more" label={t("more.back")} className={path.length ? "max-lg:hidden" : ""} />
    </>
  );
}

const BackLink = ({ href, label, className = "" }: { href: string; label: string; className?: string }) => (
  <a
    href={href}
    className={`-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-medium text-accent ${className}`}
  >
    <ChevronLeft aria-hidden className="size-5" />
    {label}
  </a>
);
