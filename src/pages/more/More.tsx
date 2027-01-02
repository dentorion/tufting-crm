import {
  Archive as ArchiveIcon,
  BadgePercent,
  Calculator,
  CalendarClock,
  ChartColumn,
  ChevronRight,
  Clock,
  Download,
  History as HistoryIcon,
  Images as ImagesIcon,
  ListChecks,
  type LucideIcon,
  Megaphone,
  Spool,
  Store,
  Upload,
} from "lucide-react";
import type { ComponentType } from "react";
import { spentOnAds } from "../../../shared/ads";
import type { State } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { zl } from "../../lib/format";
import { links, rugView, type Visit } from "../../lib/links";
import { peopleOf } from "../../lib/people";
import { BackLink, Card, IconTile, Muted, PageTitle } from "../../ui";
import { UserPicker } from "../UserPicker";
import { Ads } from "./ads/Ads";
import { Archive } from "./Archive";
import { Export } from "./Export";
import { History } from "./History";
import { Images } from "./Images";
import { Import } from "./Import";
import { Norms } from "./Norms";
import { PalettePicker } from "./PalettePicker";
import { Platforms } from "./lists/Platforms";
import { Shops } from "./lists/Shops";
import { Statuses } from "./lists/Statuses";
import { YarnCatalog } from "./lists/YarnCatalog";
import { Plans } from "./production/Plans";
import { Reports } from "./reports/Reports";
import { Zone } from "./Zone";

type Section = {
  icon: LucideIcon;
  Page: ComponentType<{ path: string[]; period?: string }>;
  /** Рисовать на одной карточке: у подразделов со списком своих карточек нет. */
  card?: boolean;
  /** Подсказка над списком в карточке. */
  note?: Key;
  /** Куда вернуться, если сюда пришли не из «Ещё». */
  backTo?: (s: State, path: string[]) => string | undefined;
  /** Внутренние экраны рисуют стрелку назад сами. Верхняя ссылка тогда всегда ведёт в «Ещё». */
  ownBack?: boolean;
  /** Подпись на кнопке, если она зависит от данных. Пусто: обычная из словаря. */
  hint?: (s: State) => string | undefined;
};
/** В архив или в рекламу пришли от ковра на складе: назад в его список. Ковёр в адресе последний. */
function toRugList(s: State, path: string[]) {
  const rug = s.rugs.find((r) => r.id === path.at(-1)),
    view = rug && rugView(rug);
  return view && links.rugs(view, rug.id);
}

const adsHint = ({ ads }: State) =>
  ads.length ? `${t("ad.count", { n: ads.length })} · ${zl(spentOnAds(ads))}` : undefined;

/** Подразделы по группам. Новый подраздел: строка здесь и две надписи more.* в словаре. */
const groups = {
  records: {
    history: { icon: HistoryIcon, Page: History },
    archive: { icon: ArchiveIcon, Page: Archive, backTo: toRugList },
    norms: { icon: Calculator, Page: Norms, card: true, note: "norms.note" },
    reports: { icon: ChartColumn, Page: Reports, ownBack: true },
  },
  promo: {
    ads: { icon: BadgePercent, Page: Ads, backTo: toRugList, hint: adsHint },
    production: { icon: CalendarClock, Page: Plans, card: true },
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
    images: { icon: ImagesIcon, Page: Images },
    zone: { icon: Clock, Page: Zone, card: true, note: "set.zone.hint" },
  },
} satisfies Record<string, Record<string, Section>>;
type Group = keyof typeof groups;
const sections = { ...groups.records, ...groups.promo, ...groups.lists, ...groups.data };
type Name = keyof typeof sections;
export const isMoreSection = (name = ""): name is Name => Object.hasOwn(sections, name);

/** Раздел «Ещё»: кто работает и подразделы. Подраздел открывается по адресу #more/<имя>.
 *  path: остаток адреса, по нему подраздел открывает свои экраны. */
type MoreProps = { section?: string; path: string[]; visit?: Visit };
export function More({ section, path, visit }: MoreProps) {
  if (isMoreSection(section)) return <SectionPage name={section} path={path} visit={visit} />;
  return (
    <div className="space-y-6">
      <Me />
      <PalettePicker />
      {(Object.keys(groups) as Group[]).map((group) => (
        <GroupLinks key={group} group={group} />
      ))}
    </div>
  );
}

/** Кто работает: две кнопки, нажатие переключает. */
function Me() {
  const { s, me, setMe } = useApp();
  return (
    <Card className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="font-semibold">{t("more.user")}</h2>
        <Muted>{t("who.hint")}</Muted>
      </div>
      <div className="max-sm:w-full">
        <UserPicker people={peopleOf(s)} chosen={me.id} onPick={setMe} />
      </div>
    </Card>
  );
}

/** Колонки у всех групп одни: карточка везде одной ширины, даже если она в группе одна. */
const COLUMNS = "@half:grid-cols-2 @wide:grid-cols-4";
function GroupLinks({ group }: { group: Group }) {
  const { s } = useApp();
  const names = Object.keys(groups[group]) as Name[];
  return (
    <nav aria-label={t(`more.group.${group}`)}>
      <h2 className="mb-3 px-1 text-[21px] font-medium leading-tight text-muted">{t(`more.group.${group}`)}</h2>
      <div className={`grid gap-3 ${COLUMNS}`}>
        {names.map((name) => {
          const { icon, hint }: Section = sections[name];
          return (
            <a
              key={name}
              href={`#more/${name}`}
              className="flex items-center gap-4 rounded-3xl border-flow p-4 transition hover:border-muted active:scale-[.98] @half:items-start @half:gap-3"
            >
              <IconTile icon={icon} tone="accent" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-tight @half:flex @half:min-h-9 @half:items-center">
                  {t(`more.${name}`)}
                </span>
                <span className="block text-sm text-muted">{hint?.(s) ?? t(`more.${name}.hint`)}</span>
              </span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-muted @half:hidden" />
            </a>
          );
        })}
      </div>
    </nav>
  );
}

function SectionPage({ name, path, visit }: { name: Name; path: string[]; visit?: Visit }) {
  const { s } = useApp();
  const { icon, Page, card, note, backTo, ownBack }: Section = sections[name];
  const back = backTo?.(s, path);
  return (
    <div className="space-y-4">
      {/* Пришли из рапорта: ссылку к нему уже нарисовал Layout. */}
      {!visit?.back &&
        (back ? <BackLink href={back} label={t("back")} /> : <SectionBack name={name} path={ownBack ? [] : path} />)}
      <PageTitle icon={icon}>{t(`more.${name}`)}</PageTitle>
      {card ? (
        <Card className="max-w-3xl">
          {note && (
            <div className="mb-3">
              <Muted>{t(note)}</Muted>
            </div>
          )}
          <Page path={path} period={visit?.period} />
        </Card>
      ) : (
        <Page path={path} period={visit?.period} />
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
