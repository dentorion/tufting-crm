import { Frame as FrameIcon, House, LayoutGrid, type LucideIcon, ShoppingCart, Warehouse } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { APP } from "../shared/app";
import type { User } from "../shared/types";
import { t } from "./i18n";
import { links } from "./lib/links";
import { isMoreSection } from "./pages/more/More";
import { BackLink, Logo, PageTitle, ToTop, UserIcon } from "./ui";

const pages = { home: House, stock: Warehouse, frame: FrameIcon, buy: ShoppingCart, more: LayoutGrid };
export type Page = keyof typeof pages;
export const isPage = (name: string): name is Page => Object.hasOwn(pages, name);

function NavLink({ page, icon: Icon, current }: { page: Page; icon: LucideIcon; current: boolean }) {
  return (
    <a
      href={`#${page}`}
      aria-current={current ? "page" : undefined}
      className="flex min-h-16 max-w-40 flex-1 flex-col items-center justify-center gap-0.5 text-sm text-muted aria-[current=page]:font-medium aria-[current=page]:text-accent lg:min-h-11 lg:max-w-none lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base lg:aria-[current=page]:bg-tint"
    >
      <span
        className={`grid h-8 w-14 place-items-center rounded-full lg:h-auto lg:w-auto ${current ? "bg-brand text-on-brand lg:bg-transparent lg:text-accent" : ""}`}
      >
        <Icon className="size-[23px] lg:size-5" />
      </span>
      {t(`nav.${page}`)}
    </a>
  );
}

/** Иконка того, кто работает: ведёт туда, где переключают человека. */
const MyIcon = ({ me }: { me: User }) => (
  <a
    href={links.who}
    aria-label={t("home.myIcon", { name: me.name })}
    title={me.name}
    className="rounded-full transition hover:brightness-110 active:scale-95"
  >
    <UserIcon icon={me.icon} className="size-11" />
  </a>
);

/** Содержимое проявляется, когда открыли другой раздел или подраздел «Ещё». Сами блоки при этом не пересоздаются. */
function Section({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { classList } = ref.current!;
    classList.remove("appear");
    void ref.current!.offsetWidth; // без пересчёта браузер не заметит, что класс сняли, и не начнёт заново
    classList.add("appear");
  }, [name]);
  // Экраны перестраиваются по своей ширине: меню слева и масштаб Windows меняют её сильнее, чем кажется.
  return (
    <div ref={ref} className="@container">
      {children}
    </div>
  );
}

/** Меню (внизу на телефоне, слева на компьютере) и заголовок раздела. «Рама» и подразделы «Ещё» рисуют заголовок сами.
 *  back: рапорт, из которого пришли. */
type LayoutProps = { page: Page; section?: string; me: User; back?: string; children: ReactNode };
export function Layout({ page, section, me, back, children }: LayoutProps) {
  const ownTitle = page === "frame" || (page === "more" && isMoreSection(section));
  return (
    <div className="lg:flex">
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-center border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:h-dvh lg:w-52 lg:shrink-0 lg:flex-col lg:justify-start lg:gap-1 lg:border-r lg:border-t-0 lg:p-4">
        <a
          href={links.home}
          className="hidden items-center gap-2.5 whitespace-nowrap rounded-xl px-2 py-3 text-[17px] font-bold transition hover:text-accent lg:flex"
        >
          <Logo className="size-8" />
          {APP.name}
        </a>
        {(Object.keys(pages) as Page[]).map((k) => (
          <NavLink key={k} page={k} icon={pages[k]} current={k === page} />
        ))}
      </nav>
      {/* Меню слева отнимает у экрана ширину. До него содержимое держим не шире, чем оно будет рядом с меню:
          иначе у порога окно становится шире, а страница уже, и раскладка скачет туда и обратно. */}
      <main className="mx-auto w-full max-w-[49rem] p-4 pb-32 lg:max-w-6xl lg:p-8">
        {back && <BackLink href={back} label={t("more.reports")} />}
        {!ownTitle && (
          <div className="mb-5">
            <PageTitle icon={pages[page]} right={page === "home" && <MyIcon me={me} />}>
              {t(`nav.${page}`)}
            </PageTitle>
          </div>
        )}
        <Section name={page === "more" ? `more/${section}` : page}>{children}</Section>
      </main>
      <ToTop />
    </div>
  );
}
