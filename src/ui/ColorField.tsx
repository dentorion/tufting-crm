import { Palette } from "lucide-react";
import { Field } from "./form";

type Props = {
  label: string;
  /** Подпись квадратика, который открывает выбор цвета. */
  choose: string;
  /** Что вписано: код может быть ещё не дописан. */
  text: string;
  /** Последний верный цвет. */
  code: string;
  isWrong: boolean;
  onChange: (text: string) => void;
  onBlur?: () => void;
};
/** Цвет: квадратик с выбором и его код, который можно вписать. */
export const ColorField = ({ label, choose, text, code, isWrong, onChange, onBlur }: Props) => (
  <div className="flex items-end gap-2">
    <input
      type="color"
      aria-label={choose}
      value={code.toLowerCase()}
      onChange={(e) => onChange(e.target.value.toUpperCase())}
      className="size-12 shrink-0 cursor-pointer rounded-xl border border-field bg-input p-1.5"
    />
    <div className="min-w-0 flex-1">
      <Field
        label={label}
        icon={Palette}
        value={text}
        maxLength={20}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={isWrong}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
    </div>
  </div>
);
