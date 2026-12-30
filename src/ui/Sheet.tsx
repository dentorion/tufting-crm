import { Check, type LucideIcon, Trash2, X } from "lucide-react";
import { createElement, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { Button } from "./basic";

type SheetProps = {
  title: string;
  icon: LucideIcon;
  submit?: string;
  submitIcon?: LucideIcon;
  cancel?: string;
  danger?: boolean;
  /** Сохранять пока нечего. */
  disabled?: boolean;
  onClose: () => void;
  children?: ReactNode;
  /** Верни "stay", чтобы окно осталось открытым. button — value нажатой кнопки отправки. */
  onSubmit?: (f: Record<string, string>, button: string) => Promise<void | "stay">;
  /** Главная кнопка сработает, даже если обязательные поля пусты. */
  lax?: boolean;
};

/** Окно с формой, а без onSubmit просто окно с кнопкой «Закрыть».
 *  Закрывается после успешного сохранения, ошибку показывает внутри. */
export function Sheet({
  title,
  icon,
  submit = t("save"),
  submitIcon = Check,
  cancel = t("cancel"),
  danger,
  lax,
  disabled,
  onSubmit,
  onClose,
  children,
}: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!onSubmit) return onClose();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const button = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? "";
    setBusy(true);
    setError("");
    try {
      if ((await onSubmit(data, button)) !== "stay") return onClose();
    } catch (x) {
      setError((x as Error).message);
    }
    setBusy(false);
  };

  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} className="sheet">
      <form className="flex max-h-[90dvh] flex-col" onSubmit={send}>
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span
            aria-hidden
            className={`grid size-11 shrink-0 place-items-center rounded-2xl ${danger ? "bg-danger/15 text-danger" : "bg-tint text-accent"}`}
          >
            {createElement(icon, { className: "size-[22px]" })}
          </span>
          <h2 className="min-w-0 flex-1 break-words text-xl font-bold leading-tight">{title}</h2>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-raised hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div
          className="scroll-area space-y-4 overflow-y-auto px-5 py-5"
          // Ошибка относится к прошлой попытке: как только что-то меняют, она уже неверна.
          onInput={() => setError("")}
          onClick={(e) => {
            if ((e.target as Element).closest("button")) setError("");
          }}
        >
          {children}
        </div>
        <div className="border-t border-line p-4">
          <p role="alert" className="mb-3 text-sm font-medium text-danger empty:hidden">
            {error}
          </p>
          {onSubmit ? (
            <div className="grid grid-cols-2 gap-3">
              <Button onClick={onClose}>{cancel}</Button>
              <Button
                primary
                type="submit"
                icon={submitIcon}
                disabled={busy || disabled}
                formNoValidate={lax}
                danger={danger}
              >
                {submit}
              </Button>
            </div>
          ) : (
            <Button className="w-full" onClick={onClose}>
              {t("close")}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}

type ConfirmProps = {
  title: string;
  submit?: string;
  cancel?: string;
  icon?: LucideIcon;
  children?: ReactNode;
  onConfirm: () => Promise<void>;
  onClose: () => void;
};
/** Подтверждение удаления, одно на всё приложение.
 *  Ставь рядом с другим окном, а не внутрь: внутри вложились бы формы. */
export const Confirm = ({
  title,
  submit = t("delete"),
  cancel,
  icon = Trash2,
  children,
  onConfirm,
  onClose,
}: ConfirmProps) => (
  <Sheet
    danger
    icon={icon}
    submitIcon={icon}
    title={title}
    submit={submit}
    cancel={cancel}
    onClose={onClose}
    onSubmit={() => onConfirm()}
  >
    {children}
  </Sheet>
);
