import { USER_ICONS } from "../../shared/domain";
import type { State, User } from "../../shared/types";

/** Кто работает в мастерской: по одному человеку на иконку, в постоянном порядке. */
export const peopleOf = (s: State): User[] => USER_ICONS.flatMap((icon) => s.users.find((u) => u.icon === icon) ?? []);
