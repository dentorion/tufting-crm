import { Package } from "lucide-react";
import { type Kind, KINDS } from "../../../shared/domain";
import type { Yarn } from "../../../shared/types";
import { t } from "../../i18n";
import { KindIcon, KindOptions, Options, Select, YarnSelect } from "../../ui";

type Props = {
  kind: Kind;
  onKind: (kind: Kind) => void;
  yarns: Yarn[];
  materials: { id: string; name: string }[];
  /** Выбранный товар. Пустая строка: новый. */
  id: string;
  onPick: (id: string) => void;
  /** Новая пряжа. like: что было выбрано до неё. */
  onNewYarn: (like?: Yarn) => void;
};
/** Что покупаем: вид, а потом товар из списка или новый. */
export const ProductSelect = ({ kind, onKind, yarns, materials, id, onPick, onNewYarn }: Props) => (
  <>
    <Select
      label={t("f.what")}
      icon={<KindIcon kind={kind} />}
      value={kind}
      onChange={(e) => onKind(e.target.value as Kind)}
    >
      <KindOptions kinds={KINDS} />
    </Select>
    {kind === "yarn" && yarns.length > 0 && <YarnSelect yarns={yarns} value={id} onPick={onPick} onNew={onNewYarn} />}
    {materials.length > 0 && (
      <Select label={t("f.material")} icon={Package} value={id} onChange={(e) => onPick(e.target.value)}>
        <Options items={materials} />
        <option value="">+ {t("f.newMaterial")}</option>
      </Select>
    )}
  </>
);
