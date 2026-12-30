import { ChevronDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { t } from "../i18n";
import { Button, ErrorText } from "./basic";

/** По сколько записей длинного списка показываем за раз. */
const PART = 20;

type Options = {
  /** Другое значение начинает список сначала: сюда передают выбранные фильтры. */
  resetOn?: string;
  /** Номер записи, которую открыли по ссылке: она видна сразу. */
  opened?: number;
  /** Сколько записей всего и как получить следующие, если на экране их ещё нет. */
  total?: number;
  load?: () => Promise<void>;
};
/** Длинный список частями. more ставят под список: кнопка «Показать ещё», пока есть что показать. */
export function useParts<T>(
  list: T[],
  { resetOn = "", opened = -1, total = list.length, load }: Options = {},
): { shown: T[]; more: ReactNode } {
  const [state, setState] = useState({ resetOn, count: PART }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const count = Math.max(state.resetOn === resetOn ? state.count : PART, opened + 1),
    next = count + PART;
  const showMore = async () => {
    setError("");
    setBusy(true);
    try {
      if (load && list.length < Math.min(next, total)) await load();
      setState({ resetOn, count: next });
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };
  return {
    shown: list.slice(0, count),
    more: total > count && (
      <div className="pt-4 text-center">
        <ErrorText>{error}</ErrorText>
        <Button icon={ChevronDown} disabled={busy} onClick={showMore}>
          {t("parts.more", { n: total - count })}
        </Button>
      </div>
    ),
  };
}
