import {
  Calendar,
  Check,
  ChevronDown,
  Coins,
  Factory,
  Frame as FrameIcon,
  Grid2x2,
  Hash,
  Info,
  Link,
  type LucideIcon,
  MessageSquareText,
  Minus,
  MoveHorizontal,
  MoveVertical,
  Package,
  Palette,
  Plus,
  Ruler,
  Scale,
  Store,
  Tag,
} from "lucide-react";
import {
  type ChangeEvent,
  type InputHTMLAttributes,
  isValidElement,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  useRef,
} from "react";
import type { Kind } from "../../shared/domain";
import { MAX_LENGTH } from "../../shared/domain";
import type { Material } from "../../shared/types";
import { type Key, t } from "../i18n";
import { qty, typedNumber, WHOLE } from "../lib/format";
import { KindIcon } from "./KindIcon";

// Иконка поля выбирается по его имени, поэтому одинаковые поля везде выглядят одинаково.
const fieldIcon: Partial<Record<string, Glyph>> = {
  date: Calendar,
  total: Coins,
  price: Coins,
  shop: Store,
  name: Tag,
  brand: Factory,
  model: Tag,
  color: Palette,
  skein_g: Scale,
  skein_m: Ruler,
  w: Scale,
  qty: Hash,
  number: Hash,
  area: Grid2x2,
  width: MoveHorizontal,
  length: MoveVertical,
  work_w: MoveHorizontal,
  work_l: MoveVertical,
  url: Link,
  comment: MessageSquareText,
  stick_qty: <KindIcon kind="stick" />,
  can: Scale,
  material: Package,
  backing: <KindIcon kind="backing" />,
  yarn: <KindIcon kind="yarn" />,
  frame: FrameIcon,
};

/** Значок цветом текста вокруг или готовый рисунок со своим цветом. */
type Glyph = LucideIcon | ReactElement;
function drawn(glyph: Glyph): ReactElement {
  if (isValidElement(glyph)) return glyph;
  const Icon = glyph as LucideIcon;
  return <Icon aria-hidden className="size-4 shrink-0" />;
}

/** Подпись, иконка слева и общий вид поля. Само поле рисует children, получая готовые классы. */
function Control({
  label,
  name,
  icon,
  chevron,
  children,
}: {
  label: string;
  name?: string;
  icon?: Glyph;
  chevron?: boolean;
  children: (className: string) => ReactNode;
}) {
  const glyph = icon ?? fieldIcon[name ?? ""];
  return (
    <label className="block text-sm text-muted">
      {label}
      <span className="relative mt-1.5 block">
        {glyph && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted *:size-[18px]">
            {drawn(glyph)}
          </span>
        )}
        {children(
          `block min-h-12 w-full rounded-xl border border-field bg-input text-base font-medium text-ink transition placeholder:font-normal hover:border-muted focus:border-accent ${glyph ? "pl-11" : "pl-3.5"} ${chevron ? "appearance-none truncate pr-10" : "pr-3.5"}`,
        )}
        {chevron && (
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted"
          />
        )}
      </span>
    </label>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;
/** Поле числа: лишний знак просто не появляется, а вставленное не числом не меняет поле. */
function NumberInput({ scale, onChange, ...p }: InputProps & { scale: number }) {
  /** Что было в поле до последней правки. */
  const typed = useRef<string>(null);
  const now = () => String(p.value ?? typed.current ?? p.defaultValue ?? "");
  const change = (e: { target: EventTarget }, last: string) => {
    const el = e.target as HTMLInputElement;
    // Прежнее значение тоже не подходит (сменили единицу): даём его исправить.
    const next = typedNumber(el.value, scale) ?? (typedNumber(last, scale) === null ? el.value : last);
    if (next !== el.value) {
      // Курсор остаётся на месте: справа от него ничего не изменилось.
      const after = el.value.length - (el.selectionEnd ?? el.value.length),
        at = Math.max(0, next.length - after);
      el.value = next;
      el.setSelectionRange(at, at);
    }
    typed.current = next;
    if (next !== now() || next !== last) onChange?.(e as ChangeEvent<HTMLInputElement>);
  };
  /** Экранная клавиатура ещё составляет слово: вмешаться сейчас значит задвоить знаки, проверяем в конце. */
  const before = useRef("");
  return (
    <input
      required
      {...p}
      inputMode={scale === WHOLE ? "numeric" : "decimal"}
      onCompositionStart={() => (before.current = now())}
      onCompositionEnd={(e) => change(e, before.current)}
      onChange={(e) => ((e.nativeEvent as InputEvent).isComposing ? onChange?.(e) : change(e, now()))}
    />
  );
}

type FieldProps = InputProps & {
  label: string;
  icon?: Glyph;
  /** Поле числа: WHOLE для целых, иначе сколько единиц базы в одной введённой. Без него в поле можно писать что угодно. */
  scale?: number;
};
export const Field = ({ label, icon, scale, ...p }: FieldProps) => (
  <Control label={label} name={p.name} icon={icon}>
    {(cls) =>
      scale ? (
        <NumberInput {...p} scale={scale} className={cls} />
      ) : (
        <input required {...p} className={`${cls} ${p.type === "color" ? "h-12 py-1.5" : ""}`} />
      )
    }
  </Control>
);

/** Необязательный комментарий, одинаковый во всех окнах. */
export const CommentField = (p: Partial<FieldProps>) => (
  <Field
    label={t("sale.comment")}
    name="comment"
    required={false}
    maxLength={MAX_LENGTH.comment}
    placeholder={t("sale.optional")}
    {...p}
  />
);

type CheckboxProps = InputHTMLAttributes<HTMLInputElement> & { className?: string; children: ReactNode };
/** Галочка с подписью. className: вид всей строки. */
export const Checkbox = ({ className = "gap-3", children, ...p }: CheckboxProps) => (
  <label className={`flex min-h-11 items-center ${className}`}>
    <input type="checkbox" {...p} className="size-5 shrink-0 accent-accent" />
    {children}
  </label>
);

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label: string; icon?: Glyph };
export const Select = ({ label, icon, children, ...p }: SelectProps) => (
  <Control label={label} name={p.name} icon={icon} chevron>
    {(cls) => (
      <select {...p} className={cls}>
        {children}
      </select>
    )}
  </Control>
);

/** Пункты списка из записей с названием. */
export const Options = ({ items }: { items: { id: string; name: string }[] }) =>
  items.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));

export const KindOptions = ({ kinds }: { kinds: readonly Kind[] }) =>
  kinds.map((k) => (
    <option key={k} value={k}>
      {t(`kind.${k}`)}
    </option>
  ));

/** Материалы с остатком: «Полотно, 4 м²». */
export const MaterialOptions = ({ materials }: { materials: Material[] }) =>
  materials.map((m) => (
    <option key={m.id} value={m.id}>
      {m.name}, {qty(m.kind, m.qty)}
    </option>
  ));

/** Сколько вариантов помещается в ряд на телефоне. Когда их больше, ряды короче: так у подписей остаётся место. */
const MAX_IN_ROW = 4;
const SHORT_ROW = 3;
/** Крупные варианты ответа внутри окна: выбран всегда один. */
export function Choice<T>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: T | undefined;
  items: [T, string, LucideIcon][];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${items.length > MAX_IN_ROW ? SHORT_ROW : items.length}, minmax(0, 1fr))` }}
    >
      {items.map(([v, text, Icon]) => (
        <button
          type="button"
          key={text}
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className="flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-raised px-2 py-2 text-sm transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:font-semibold aria-pressed:text-accent"
        >
          <Icon aria-hidden className="size-5" />
          {text}
        </button>
      ))}
    </div>
  );
}

/** Небольшое число кнопками «меньше» и «больше»: на телефоне это быстрее клавиатуры. */
export function Stepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const button = (Icon: LucideIcon, name: Key, next: number) => (
    <button
      type="button"
      aria-label={`${label}: ${t(name)}`}
      disabled={next < 0 || next > max}
      onClick={() => onChange(next)}
      className="grid size-11 place-items-center rounded-xl border border-line bg-raised transition hover:border-muted disabled:opacity-40"
    >
      <Icon aria-hidden className="size-[18px]" />
    </button>
  );
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <span className="min-w-0 flex-1 text-sm text-muted">{label}</span>
      {button(Minus, "less", value - 1)}
      <output className="min-w-14 text-center font-semibold">{t("ofMax", { n: value, max })}</output>
      {button(Plus, "more", value + 1)}
    </div>
  );
}

/** Выделенная подсказка в окне: что произойдёт после нажатия. */
export const Note = ({
  icon: Icon = Info,
  danger,
  children,
}: {
  icon?: LucideIcon;
  danger?: boolean;
  children: ReactNode;
}) => (
  <div
    className={`flex items-start gap-3 rounded-xl p-3.5 text-sm ${danger ? "bg-danger/10 text-danger" : "bg-raised text-ink"}`}
  >
    <Icon aria-hidden className={`mt-px size-[18px] shrink-0 ${danger ? "" : "text-accent"}`} />
    <div>{children}</div>
  </div>
);

const CHIP_COLUMNS = { 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" };
/** Переключатель фильтра или раздела на экране. */
export function Chips<T extends string>({
  value,
  onChange,
  items,
  label,
  spaced,
  strong,
  columns = 2,
}: {
  value: T;
  onChange: (v: T) => void;
  items: [T, string, Glyph?][];
  /** Что выбирают: для экранного диктора. */
  label?: string;
  /** Кнопки чуть дальше друг от друга. */
  spaced?: boolean;
  /** Полужирные подписи: переключает разделы страницы, а не отбор. */
  strong?: boolean;
  /** Сколько в ряд на телефоне. */
  columns?: keyof typeof CHIP_COLUMNS;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`grid ${CHIP_COLUMNS[columns]} md:flex md:flex-wrap ${spaced ? "gap-3" : "gap-2"}`}
    >
      {items.map(([k, label, icon]) => (
        <button
          type="button"
          key={k}
          aria-pressed={k === value}
          onClick={() => onChange(k)}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm sm:gap-2 sm:px-3 ${k === value || strong ? "font-semibold" : ""} ${k === value ? "border-accent bg-tint text-accent" : "border-line bg-surface"}`}
        >
          {icon && drawn(icon)}
          <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{label}</span>
        </button>
      ))}
    </div>
  );
}

/** Несколько вариантов сразу: все на виду, выбор одним нажатием. */
export function Toggles({
  label,
  hint,
  items,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  items: [id: string, text: string][];
  value: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="text-sm text-muted">
      {label}
      <div className="mt-1.5 mb-2 flex flex-wrap gap-2">
        {items.map(([id, text]) => {
          const on = value.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== id) : [...value, id])}
              className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-line bg-raised px-3 font-medium text-ink transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:text-accent"
            >
              {on && <Check aria-hidden className="size-4 shrink-0" />}
              <span className="truncate">{text}</span>
            </button>
          );
        })}
      </div>
      {hint}
    </div>
  );
}

/** Выпадающий список с галочками. */
export function MultiSelect<T extends string>({
  label,
  none,
  items,
  value,
  onChange,
}: {
  label: string;
  none: string;
  items: [T, string, Glyph][];
  value: T[];
  onChange: (v: T[]) => void;
}) {
  const chosen = items.filter(([k]) => value.includes(k)).map(([, text]) => text);
  return (
    <div className="text-sm text-muted">
      {label}
      <details className="group mt-1.5 rounded-xl border border-field bg-input text-base text-ink">
        <summary
          aria-label={label}
          className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3.5 py-2 font-medium"
        >
          <Package aria-hidden className="size-[18px] shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            {chosen.length ? chosen.join(", ") : <span className="font-normal text-muted">{none}</span>}
          </span>
          <ChevronDown aria-hidden className="size-[18px] shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="border-t border-line p-1">
          {items.map(([k, text, icon]) => (
            <Checkbox
              key={k}
              className="gap-3 rounded-lg px-2 hover:bg-surface"
              checked={value.includes(k)}
              onChange={(e) => onChange(e.target.checked ? [...value, k] : value.filter((x) => x !== k))}
            >
              <span className="text-muted">{drawn(icon)}</span>
              {text}
            </Checkbox>
          ))}
        </div>
      </details>
    </div>
  );
}
