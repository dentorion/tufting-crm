import { Plus, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import { APP } from "../../shared/app";
import { MAX_LENGTH } from "../../shared/domain";
import { sameName } from "../../shared/names";
import type { State } from "../../shared/types";
import { t } from "../i18n";
import { request } from "../lib/api";
import { Button, ErrorText, Logo, Muted } from "../ui";

/** Первый экран: кто сейчас работает. Это подпись в истории, а не вход по паролю. */
export function Who({ s, pick, onState }: { s: State; pick: (id: string) => void; onState: (s: State) => void }) {
  const [error, setError] = useState("");
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name"));
    try {
      const next = await request("users", { name });
      onState(next);
      pick(next.users.find((u) => sameName(u.name, name))!.id);
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <main className="mx-auto max-w-md space-y-3 p-5 pt-16">
      <div className="flex items-center gap-4 pb-6">
        <Logo className="size-14" />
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
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-field bg-input px-3"
        />
        <Button primary icon={Plus} type="submit">
          {t("add")}
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </main>
  );
}
