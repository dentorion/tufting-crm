import type { User } from "../../shared/types";
import { Check } from "lucide-react";
import { t } from "../i18n";
import { UserIcon } from "../ui";
import { PickButton } from "./more/PickButton";

type Props = { people: User[]; chosen?: string; onPick: (id: string) => void };
/** Кто работает на этом устройстве. Нажатие сразу переключает. */
export const UserPicker = ({ people, chosen, onPick }: Props) => (
  <div role="group" aria-label={t("who.title")} className="flex gap-2">
    {people.map(({ id, name, icon }) => (
      <PickButton
        key={id}
        chosen={id === chosen}
        onClick={() => onPick(id)}
        className="min-w-0 items-center gap-1.5 py-2 pl-2 pr-2.5 text-base! sm:min-w-44 sm:gap-3 sm:pl-2.5 sm:pr-3"
      >
        <UserIcon icon={icon} className="size-9 sm:size-11" />
        <span className="min-w-0 flex-1 break-words text-left">{name}</span>
        {id === chosen && <Check aria-hidden className="size-4 shrink-0 sm:size-5" />}
      </PickButton>
    ))}
  </div>
);
