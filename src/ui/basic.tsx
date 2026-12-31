import { ChevronLeft, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import type { Yarn } from "../../shared/types";
import { t } from "../i18n";
import { zl } from "../lib/format";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Главное действие экрана. */
  primary?: boolean;
  /** Важное, но не главное: цветной текст на приглушённой подложке. */
  soft?: boolean;
  /** Удаление и списание. */
  danger?: boolean;
  icon?: LucideIcon;
};
export function Button({ primary, soft, danger, icon: Icon, className = "", children, ...p }: ButtonProps) {
  const look = danger
    ? "bg-danger text-on-danger hover:brightness-110"
    : primary
      ? "bg-brand text-on-brand hover:bg-brand-soft"
      : soft
        ? "bg-tint text-accent hover:bg-tint-strong"
        : "border border-line bg-raised hover:border-muted";
  return (
    <button
      type="button"
      {...p}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 font-semibold transition active:scale-[.98] disabled:opacity-50 ${look} ${className}`}
    >
      {Icon && <Icon aria-hidden className="size-[18px] shrink-0" />}
      {children}
    </button>
  );
}

type SmallButtonProps = { icon: LucideIcon; text: string; label?: string; iconOnly?: boolean; onClick: () => void };
/** Невысокая кнопка с подписью. Нажимается область 44 px, на вид кнопка меньше.
 *  iconOnly прячет подпись на телефоне, тогда о действии говорят label и подсказка. */
export const SmallButton = ({ icon: Icon, text, label = text, iconOnly, onClick }: SmallButtonProps) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className="group grid min-h-11 min-w-11 shrink-0 place-items-center"
  >
    <span
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-raised text-sm font-semibold whitespace-nowrap transition group-hover:border-muted group-active:scale-95 ${iconOnly ? "w-9 @half:w-auto @half:px-3" : "px-3"}`}
    >
      <Icon aria-hidden className="size-[18px] shrink-0" />
      <span className={iconOnly ? "hidden @half:inline" : ""}>{text}</span>
    </span>
  </button>
);

/** Маленькая кнопка в строке списка: только иконка, название читает экранный диктор. */
export function IconButton({
  icon: Icon,
  label,
  danger,
  boxed,
  href,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  danger?: boolean;
  /** Квадрат 44 px с рамкой: кнопка стоит отдельно, а не в ряду значков. */
  boxed?: boolean;
} & ({ href: string; onClick?: undefined } | { href?: undefined; onClick: () => void })) {
  const look = {
    "aria-label": label,
    title: label,
    className: `grid place-items-center text-muted transition ${boxed ? "size-11 rounded-xl border border-line bg-raised hover:border-muted" : "h-11 w-9 rounded-lg"} ${danger ? "hover:bg-danger/10 hover:text-danger" : "hover:bg-raised hover:text-ink"}`,
    children: <Icon aria-hidden className="size-4" />,
  };
  // С адресом это ссылка: её можно открыть и в новой вкладке.
  return href ? <a href={href} {...look} /> : <button type="button" onClick={onClick} {...look} />;
}

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-3xl border border-line bg-surface p-4 sm:p-5 ${className}`}>{children}</section>
);

export const Muted = ({ children }: { children: ReactNode }) => (
  <div className="text-sm font-normal text-muted">{children}</div>
);

/** Красный прочерк вместо числа, которое приложение ещё не считает. href: где заполнить то, чего не хватает. */
export function NotCounted({ href }: { href?: string }) {
  const dash = (
    <span role="img" aria-label={t("notCounted")} title={t("notCounted")} className="font-bold text-danger">
      —
    </span>
  );
  // Нажимается область больше самого прочерка, на раскладку она не влияет.
  return href ? (
    <a href={href} className="relative z-10 -m-2 inline-block p-2">
      {dash}
    </a>
  ) : (
    dash
  );
}

/** Значок на плитке. accent: требует внимания. color: цвет значка на обычной плитке, из lib/icons.ts. */
type TileProps = { icon: LucideIcon; tone?: "accent"; color?: string };
export function IconTile({ icon: Icon, tone, color = "text-muted" }: TileProps) {
  const look = tone === "accent" ? "bg-tint text-accent" : `bg-raised ${color}`;
  return (
    <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl ${look}`}>
      <Icon className="size-[18px]" />
    </span>
  );
}

export const Title = ({
  right,
  children,
  ...tile
}: TileProps & {
  right?: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex items-center gap-3">
    <IconTile {...tile} />
    <h2 className="flex-1 text-lg font-semibold leading-tight">{children}</h2>
    {right}
  </div>
);

type RowProps = { children: ReactNode; ref?: Ref<HTMLDivElement>; className?: string };
export const Row = ({ children, ref, className = "" }: RowProps) => (
  <div ref={ref} className={`flex items-center gap-3 border-b border-line py-3 last:border-0 ${className}`}>
    {children}
  </div>
);

/** Крупная сумма: число главное, валюта мельче. */
export function Money({ gr, className = "" }: { gr: number; className?: string }) {
  const [, amount, unit] = /^(.*?)(\D*)$/.exec(zl(gr))!;
  return (
    <div className={`whitespace-nowrap font-bold tracking-tight ${className}`}>
      {amount}
      <span className="text-[0.5em] font-semibold">{unit}</span>
    </div>
  );
}

/** Название товара, у пряжи с образцом цвета. */
export const ProductName = ({ name, yarn }: { name: string; yarn?: Yarn }) => (
  <div className="flex items-center gap-2 font-medium">
    {yarn && (
      <span aria-hidden className="size-3.5 shrink-0 rounded border border-edge" style={{ background: yarn.hex }} />
    )}
    <span className="min-w-0 break-words">{name}</span>
  </div>
);

export const ErrorText = ({ children }: { children: string }) => (
  <p role="alert" className="text-sm text-danger empty:hidden">
    {children}
  </p>
);

type PageTitleProps = { icon: LucideIcon; right?: ReactNode; children: ReactNode };
/** Заголовок страницы с её иконкой из меню. right: кнопка у правого края. */
export const PageTitle = ({ icon: Icon, right, children }: PageTitleProps) => (
  <div className="flex min-h-11 items-center justify-between gap-3">
    <h1 className="flex min-w-0 items-center gap-3 text-3xl font-bold">
      <Icon aria-hidden className="size-8 shrink-0 text-accent" />
      {children}
    </h1>
    {right}
  </div>
);

type BackLinkProps = { href: string; label: string; className?: string };
export const BackLink = ({ href, label, className = "" }: BackLinkProps) => (
  <a
    href={href}
    className={`-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 font-medium text-accent ${className}`}
  >
    <ChevronLeft aria-hidden className="size-5" />
    {label}
  </a>
);
