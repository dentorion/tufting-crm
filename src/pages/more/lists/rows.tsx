import { type LucideIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { MAX_LENGTH } from "../../../../shared/domain";
import { t } from "../../../i18n";
import { useActWithConsent, useApp } from "../../../lib/api";
import { Button, Confirm, ErrorText, Field, IconButton, Note, Sheet } from "../../../ui";

/** Чем управляет строка. Из имени складываются действия сервера (brand.edit) и надписи (set.brand.editTitle). */
type Kind = "platform" | "status" | "brand" | "model";

type EditableRowProps = {
  kind: Kind;
  item: { id: string; name: string };
  icon?: LucideIcon;
  /** Основной этап: можно переименовать, но не удалить. */
  fixed?: boolean;
  /** Кнопки перед «Изменить». */
  actions?: ReactNode;
  /** Название строки, если это не просто текст. */
  children?: ReactNode;
};
/** Строка списка настроек: переименовать и удалить. */
export function EditableRow({ kind, item, icon: Icon, fixed, actions, children }: EditableRowProps) {
  const { act } = useApp(),
    actWithConsent = useActWithConsent();
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const close = () => setOpen(null),
    { id, name } = item;
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      {Icon && <Icon aria-hidden className="size-[18px] shrink-0 text-muted" />}
      <div className="min-w-0 flex-1 break-words">{children || name}</div>
      <div className="-mr-2 flex shrink-0">
        {actions}
        <IconButton icon={Pencil} label={t("set.edit", { name })} onClick={() => setOpen("edit")} />
        {!fixed && (
          <IconButton danger icon={Trash2} label={t("set.remove", { name })} onClick={() => setOpen("remove")} />
        )}
      </div>
      {open === "edit" && (
        <Sheet
          icon={Pencil}
          title={t(`set.${kind}.editTitle`)}
          onClose={close}
          onSubmit={(f) => actWithConsent(`${kind}.edit`, { id, name: f.name })}
        >
          <Field label={t("f.name")} name="name" maxLength={MAX_LENGTH.listName} defaultValue={name} />
          <Note>{t(`set.${kind}.editHint`)}</Note>
        </Sheet>
      )}
      {open === "remove" && (
        <Confirm title={t("del.title", { name })} onClose={close} onConfirm={() => act(`${kind}.remove`, { id })}>
          <Note>{t(`set.${kind}.removeHint`)}</Note>
        </Confirm>
      )}
    </div>
  );
}

/** compact: узкая колонка, у кнопки остаётся только значок. */
type AddRowProps = { kind: Kind; compact?: boolean; extra?: object; autoFocus?: boolean; onDone?: () => void };
/** Последняя строка списка: вписать название и добавить. extra: куда добавляем. */
export function AddRow({ kind, compact, extra, autoFocus, onDone }: AddRowProps) {
  const { act } = useApp();
  const [name, setName] = useState(""),
    [error, setError] = useState("");
  const add = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await act(`${kind}.add`, { ...extra, name });
      setName("");
      setError("");
      onDone?.();
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <form className="pt-3" onSubmit={add}>
      <div className="flex gap-2">
        <input
          required
          autoFocus={autoFocus}
          maxLength={MAX_LENGTH.listName}
          aria-label={t(`set.${kind}.add`)}
          placeholder={t(`set.${kind}.add`)}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-field bg-input px-3.5 transition hover:border-muted focus:border-accent"
        />
        <Button type="submit" soft={!!name.trim()} icon={Plus} aria-label={`${t("add")}: ${t(`set.${kind}.add`)}`}>
          {!compact && <span className="hidden sm:inline">{t("add")}</span>}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Список строк с тонкими линиями между ними. */
export const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-line border-y border-line last:border-b-0 empty:hidden">{children}</ul>
);
