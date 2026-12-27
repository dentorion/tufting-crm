import { Frame as FrameIcon, House, type LucideIcon, Menu, ShoppingCart, Warehouse } from "lucide-react";
import type { ReactNode } from "react";
import { APP } from "../shared/app";
import type { User } from "../shared/types";
import { t } from "./i18n";
import { links } from "./lib/links";
import { isMoreSection } from "./pages/more/More";
import { Logo, PageTitle, UserIcon } from "./ui";

const pages = { home: House, stock: Warehouse, frame: FrameIcon, buy: ShoppingCart, more: Menu };
export type Page = keyof typeof pages;
export const isPage = (name: string): name is Page => Object.hasOwn(pages, name);

function NavLink({ page, icon: Icon, current }: { page: Page; icon: LucideIcon; current: boolean }) {
  return (
    <a
      href={`#${page}`}
      aria-current={current ? "page" : undefined}
      className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm text-muted aria-[current=page]:font-medium aria-[current=page]:text-accent md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-base md:aria-[current=page]:bg-tint"
    >
      <span
        className={`grid h-8 w-14 place-items-center rounded-full md:h-auto md:w-auto ${current ? "bg-brand text-on-brand md:bg-transparent md:text-accent" : ""}`}
      >
        <Icon className="size-[23px] md:size-5" />
      </span>
      {t(`nav.${page}`)}
    </a>
  );
}

/** Иконка того, кто работает: ведёт к её выбору. */
const MyIcon = ({ me }: { me: User }) => (
  <a
    href={links.userIcon}
    aria-label={t("home.myIcon", { name: me.name })}
    title={me.name}
    className="rounded-full transition hover:brightness-110 active:scale-95"
  >
    <UserIcon icon={me.icon} className="size-11" />
  </a>
);

/** Меню (внизу на телефоне, слева на компьютере) и заголовок раздела. «Рама» и подразделы «Ещё» рисуют заголовок сами. */
type LayoutProps = { page: Page; section?: string; me: User; children: ReactNode };
export function Layout({ page, section, me, children }: LayoutProps) {
  const ownTitle = page === "frame" || (page === "more" && isMoreSection(section));
  return (
    <div className="md:flex">
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-4">
        <a
          href={links.home}
          className="hidden items-center gap-2.5 whitespace-nowrap rounded-xl px-2 py-3 text-[17px] font-bold transition hover:text-accent md:flex"
        >
          <Logo className="size-8" />
          {APP.name}
        </a>
        {(Object.keys(pages) as Page[]).map((k) => (
          <NavLink key={k} page={k} icon={pages[k]} current={k === page} />
        ))}
      </nav>
      <main className="mx-auto w-full max-w-6xl p-4 pb-32 md:p-8">
        {!ownTitle && (
          <div className="mb-5">
            <PageTitle icon={pages[page]} right={page === "home" && <MyIcon me={me} />}>
              {t(`nav.${page}`)}
            </PageTitle>
          </div>
        )}
        {/* Экраны перестраиваются по своей ширине: меню слева и масштаб Windows меняют её сильнее, чем кажется. */}
        <div className="@container">{children}</div>
      </main>
    </div>
  );
}
