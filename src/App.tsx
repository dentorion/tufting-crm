import { type ReactNode, useEffect, useState } from "react";
import type { UserIcon } from "../shared/domain";
import type { State } from "../shared/types";
import { t } from "./i18n";
import { isPage, Layout, type Page } from "./Layout";
import { AppContext, RefusedError, request } from "./lib/api";
import { setTimeZone } from "./lib/format";
import { Buy } from "./pages/buy/Buy";
import { FramePage } from "./pages/frame/FramePage";
import { Home } from "./pages/home/Home";
import { More } from "./pages/more/More";
import { Stock } from "./pages/stock/Stock";
import { Who } from "./pages/Who";
import { Button } from "./ui";

const USER_KEY = "user";

/** Адрес #more/yarn/<фирма> → раздел more, подраздел yarn, дальше path: ["<фирма>"]. */
function readRoute(): { page: Page; section?: string; path: string[] } {
  const [name, section, ...path] = location.hash.slice(1).split("/");
  return isPage(name) ? { page: name, section, path } : { page: "home", path: [] };
}

/** Данные, кто работает и какой раздел открыт. */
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

  const act = async (type: string, body: object) => {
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
  const setIcon = async (icon: UserIcon) => setS(await request("icon", { icon }, me.id));
  const content: Record<Page, ReactNode> = {
    home: <Home />,
    // key: переход из меню после ссылки на часть раздела открывает раздел с начала.
    stock: <Stock key={section} link={section} rugId={path[0]} />,
    frame: <FramePage />,
    buy: <Buy key={section} link={section} />,
    more: <More section={section} path={path} onChangeUser={forget} />,
  };
  return (
    <AppContext value={{ s, me, act, upload, importFile, setZone, setIcon }}>
      <Layout page={page} section={section} me={me}>
        {content[page]}
      </Layout>
    </AppContext>
  );
}
