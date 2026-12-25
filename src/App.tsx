import {
  Frame as FrameIcon,
  House,
  type LucideIcon,
  Menu,
  Plus,
  ShoppingCart,
  UserRound,
  Warehouse,
} from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { APP } from "../shared/app";
import { MAX_LENGTH, type UserIcon as UserIconName } from "../shared/domain";
import type { State, User } from "../shared/types";
import { t } from "./i18n";
import { AppContext, request } from "./lib/api";
import { setTimeZone } from "./lib/format";
import { links } from "./lib/links";
import { Buy } from "./pages/buy/Buy";
import { FramePage } from "./pages/frame/FramePage";
import { Home } from "./pages/home/Home";
import { isMoreSection, More } from "./pages/more/More";
import { Stock } from "./pages/stock/Stock";
import { Button, Muted, PageTitle, UserIcon } from "./ui";

const pages = { home: House, stock: Warehouse, frame: FrameIcon, buy: ShoppingCart, more: Menu };
type Page = keyof typeof pages;
const USER_KEY = "user";

/** Адрес #more/settings/yarn → раздел more, подраздел settings, дальше path: ["yarn"]. */
function readRoute(): { page: Page; section?: string; path: string[] } {
  const [name, section, ...path] = location.hash.slice(1).split("/");
  return Object.hasOwn(pages, name) ? { page: name as Page, section, path } : { page: "home", path: [] };
}

function NavLink({ page, icon: Icon, current }: { page: Page; icon: LucideIcon; current: boolean }) {
  return (
    <a
      href={`#${page}`}
      aria-current={current ? "page" : undefined}
      className="flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-sm text-muted aria-[current=page]:font-medium aria-[current=page]:text-accent md:min-h-11 md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-base md:aria-[current=page]:bg-accent/12"
    >
      <span
        className={`grid h-8 w-14 place-items-center rounded-full md:h-auto md:w-auto ${current ? "bg-accent text-on-accent md:bg-transparent md:text-accent" : ""}`}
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
function Layout({ page, section, me, children }: LayoutProps) {
  const ownTitle = page === "frame" || (page === "more" && isMoreSection(section));
  return (
    <div className="md:flex">
      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-dvh md:w-52 md:shrink-0 md:flex-col md:gap-1 md:border-r md:border-t-0 md:p-4">
        <a
          href={links.home}
          className="hidden items-center gap-2.5 whitespace-nowrap rounded-xl px-2 py-3 text-[17px] font-bold transition hover:text-accent md:flex"
        >
          <img src="/logo.svg" alt="" className="size-8" />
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
        {children}
      </main>
    </div>
  );
}

/** Первый экран: кто сейчас работает. Это подпись в истории, а не вход по паролю. */
function Who({ s, pick, onState }: { s: State; pick: (id: string) => void; onState: (s: State) => void }) {
  const [error, setError] = useState("");
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    try {
      const next = await request("users", { name });
      onState(next);
      pick(next.users.find((u) => u.name === name)!.id);
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <main className="mx-auto max-w-md space-y-3 p-5 pt-16">
      <div className="flex items-center gap-4 pb-6">
        <img src="/logo.svg" alt="" className="size-14" />
        <div className="text-3xl font-bold">{APP.name}</div>
      </div>
      <h1 className="text-2xl font-semibold">{t("who.title")}</h1>
      <Muted>{t("who.hint")}</Muted>
      {s.users.map((u) => (
        <Button key={u.id} icon={UserRound} className="w-full" onClick={() => pick(u.id)}>
          {u.name}
        </Button>
      ))}
      <form className="flex gap-2" onSubmit={add}>
        <input
          name="name"
          required
          maxLength={MAX_LENGTH.userName}
          aria-label={t("who.new")}
          placeholder={t("who.new")}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3"
        />
        <Button primary icon={Plus} type="submit">
          {t("add")}
        </Button>
      </form>
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    </main>
  );
}

export function Root() {
  const [s, setS] = useState<State | null>(null),
    [error, setError] = useState("");
  const [userId, setUserId] = useState(localStorage.getItem(USER_KEY) ?? ""),
    [{ page, section, path }, setRoute] = useState(readRoute);

  const load = async () => {
    try {
      setS(await request("state"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    load();
    const onHash = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    // Вернулись к вкладке: за это время данные мог изменить другой человек.
    const onVisible = () => {
      if (!document.hidden) load();
    };
    addEventListener("hashchange", onHash);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      removeEventListener("hashchange", onHash);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!s)
    return (
      <main className="p-10 text-center">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button className="mt-3" onClick={load}>
              {t("retry")}
            </Button>
          </>
        ) : (
          t("loading")
        )}
      </main>
    );

  const me = s.users.find((u) => u.id === userId);
  const pick = (id: string) => {
    localStorage.setItem(USER_KEY, id);
    setUserId(id);
  };
  const forget = () => {
    localStorage.removeItem(USER_KEY);
    setUserId("");
  };
  if (!me) return <Who s={s} onState={setS} pick={pick} />;

  setTimeZone(me.timezone);

  const act = async (type: string, body: object) => setS(await request(`act/${type}`, body, me.id));
  const upload = async (path: string, file: Blob) => setS(await request(path, file, me.id));
  const setZone = async (timezone: string | null) => setS(await request("timezone", { timezone }, me.id));
  const setIcon = async (icon: UserIconName) => setS(await request("icon", { icon }, me.id));
  const content: Record<Page, ReactNode> = {
    home: <Home />,
    // key: переход из меню после ссылки на часть раздела открывает раздел с начала.
    stock: <Stock key={section} link={section} />,
    frame: <FramePage />,
    buy: <Buy key={section} link={section} />,
    more: <More section={section} path={path} onChangeUser={forget} />,
  };
  return (
    <AppContext value={{ s, me, act, upload, setZone, setIcon }}>
      <Layout page={page} section={section} me={me}>
        {content[page]}
      </Layout>
    </AppContext>
  );
}
