import { flushSync } from "react-dom";
import { type ReactNode, useEffect, useState } from "react";
import type { State } from "../shared/types";
import { t } from "./i18n";
import { isPage, Layout, type Page } from "./Layout";
import { type Act, AppContext, RefusedError, request } from "./lib/api";
import { setTimeZone } from "./lib/format";
import { Buy } from "./pages/buy/Buy";
import { FramePage } from "./pages/frame/FramePage";
import { Home } from "./pages/home/Home";
import { More } from "./pages/more/More";
import { Stock } from "./pages/stock/Stock";
import { Who } from "./pages/Who";
import { readVisit, type Visit } from "./lib/links";
import { peopleOf } from "./lib/people";
import { watchRoute } from "./lib/route";
import { Button } from "./ui";

const USER_KEY = "user";

/** Адрес #more/yarn/<фирма> → раздел more, подраздел yarn, дальше path: ["<фирма>"]. После «?»: из какого рапорта пришли. */
function readRoute(): { page: Page; section?: string; path: string[]; visit?: Visit } {
  const [address, query] = location.hash.slice(1).split("?"),
    [name, section, ...path] = address.split("/");
  return isPage(name) ? { page: name, section, path, visit: readVisit(query) } : { page: "home", path: [] };
}

/** Данные, кто работает и какой раздел открыт. */
export function Root() {
  const [s, setS] = useState<State | null>(null),
    [error, setError] = useState("");
  const [userId, setUserId] = useState(localStorage.getItem(USER_KEY) ?? ""),
    [{ page, section, path, visit }, setRoute] = useState(readRoute);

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
    const onReplace = () => setRoute(readRoute());
    let shown = readRoute().page,
      homeTop = 0;
    const unwatch = watchRoute((isBack) => {
      if (shown === "home") homeTop = window.scrollY;
      shown = readRoute().page;
      // «Назад» на «Главную»: на то же место. Страницу рисуем сразу, иначе прокручивать ещё нечего.
      const isHomeAgain = isBack && shown === "home";
      if (isHomeAgain) flushSync(onReplace);
      else onReplace();
      window.scrollTo(0, isHomeAgain ? homeTop : 0);
    }, onReplace);
    // Вернулись к вкладке: за это время данные мог изменить другой человек.
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unwatch();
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

  const people = peopleOf(s),
    me = people.find((u) => u.id === userId);
  const pick = (id: string) => {
    localStorage.setItem(USER_KEY, id);
    setUserId(id);
  };
  if (!me) return <Who people={people} onPick={pick} />;

  setTimeZone(me.timezone);

  const act: Act = async (type, body) => {
    try {
      setS(await request(`act/${type}`, body, me.id));
    } catch (e) {
      // Отказ часто значит, что данные успел изменить другой человек. Показываем рядом с ошибкой то, что есть сейчас.
      if (e instanceof RefusedError) await load();
      throw e;
    }
  };
  const upload = async (path: string, file: Blob) => setS(await request(path, file, me.id));
  const importFile = async (doc: object) => setS(await request("import", doc, me.id));
  const setZone = async (timezone: string | null) => setS(await request("timezone", { timezone }, me.id));
  const opened = `${section} ${visit?.period}`;
  const content: Record<Page, ReactNode> = {
    home: <Home />,
    // key: переход из меню после ссылки на часть раздела открывает раздел с начала.
    stock: <Stock key={opened} link={section} rugId={path[0]} period={visit?.period} />,
    frame: <FramePage />,
    buy: <Buy key={opened} link={section} firstPeriod={visit?.period} />,
    more: <More section={section} path={path} visit={visit} />,
  };
  return (
    <AppContext value={{ s, me, act, upload, importFile, setZone, setMe: pick }}>
      <Layout page={page} section={section} me={me} back={visit?.back}>
        {content[page]}
      </Layout>
    </AppContext>
  );
}
