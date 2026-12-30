import { APP } from "../../shared/app";
import type { User } from "../../shared/types";
import { t } from "../i18n";
import { Logo, Muted } from "../ui";
import { UserPicker } from "./UserPicker";

/** Первый экран на новом устройстве: кто работает. Это подпись в истории, а не вход по паролю. */
export const Who = ({ people, onPick }: { people: User[]; onPick: (id: string) => void }) => (
  <main className="mx-auto max-w-md space-y-3 p-5 pt-16">
    <div className="flex items-center gap-4 pb-6">
      <Logo className="size-14" />
      <div className="text-3xl font-bold">{APP.name}</div>
    </div>
    <h1 className="text-2xl font-semibold">{t("who.title")}</h1>
    <Muted>{t("who.hint")}</Muted>
    <UserPicker people={people} onPick={onPick} />
  </main>
);
