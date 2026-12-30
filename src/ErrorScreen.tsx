import { Component, type ReactNode } from "react";
import { t } from "./i18n";
import { links } from "./lib/links";
import { Button } from "./ui";

/** Экран сломался: вместо белой страницы говорим об этом и даём выход. Если не открылась сама программа, сообщение
 *  показывает index.html. */
export class ErrorScreen extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};
  static getDerivedStateFromError = (error: Error) => ({ error });

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const goHome = () => {
      location.hash = links.home;
      location.reload();
    };
    return (
      <main role="alert" className="mx-auto max-w-md space-y-4 p-6 pt-20 text-center">
        <h1 className="text-xl font-semibold">{t("crash.title")}</h1>
        <p className="text-muted">{t("crash.text")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button primary onClick={() => location.reload()}>
            {t("crash.reload")}
          </Button>
          <Button onClick={goHome}>{t("crash.home")}</Button>
        </div>
        <p className="break-words text-xs text-muted">{error.message}</p>
      </main>
    );
  }
}
