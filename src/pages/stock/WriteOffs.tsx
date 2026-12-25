import { Hand, List, Package, PackageMinus, Spool } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { State, WriteOff } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, usedQty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { productOf, STOCK_KINDS } from "../../lib/stock";
import { Button, Card, Chips, IconTile, KindOptions, Muted, ProductName, Row, Select, Title } from "../../ui";
import { WriteOffSheet } from "./WriteOffSheet";

const isManual = (w: WriteOff) => w.type === "stock.writeoff" || w.type === "skein.adjust";
type Source = "all" | "auto" | "manual";

/** Вкладка «Списания»: весь расход со склада, ручной и в работе. */
export function WriteOffs() {
  const { s } = useApp();
  const [source, setSource] = useState<Source>("all"),
    [kind, setKind] = useState<Kind | "">(""),
    [open, setOpen] = useState(false);
  const list = s.writeoffs
    .filter((w) => source === "all" || isManual(w) === (source === "manual"))
    .filter((w) => !kind || productOf(s, w).kind === kind);
  return (
    <div className="space-y-4">
      <Button primary icon={PackageMinus} className="w-full md:w-auto" onClick={() => setOpen(true)}>
        {t("off.add")}
      </Button>
      {/* Chips рисует сетку в две колонки, а здесь на телефоне нужны три. */}
      <div className="grid grid-cols-3 gap-2 *:contents">
        <Chips
          value={source}
          onChange={setSource}
          items={[
            ["all", t("off.all"), List],
            ["auto", t("off.auto"), Spool],
            ["manual", t("off.manual"), Hand],
          ]}
        />
      </div>
      <div className="md:max-w-xs">
        <Select
          label={t("f.material")}
          icon={kind ? kindIcon[kind] : Package}
          value={kind}
          onChange={(e) => setKind(e.target.value as Kind | "")}
        >
          <option value="">{t("off.allKinds")}</option>
          <KindOptions kinds={[...STOCK_KINDS, "tool"]} />
        </Select>
      </div>
      <Card>
        <Title icon={PackageMinus}>{t("off.title")}</Title>
        {list.map((w) => (
          <WriteOffRow key={w.id} entry={w} />
        ))}
        {!list.length && (
          <div className="mt-3">
            <Muted>{t("off.none")}</Muted>
          </div>
        )}
        <div className="mt-3">
          <Muted>{t("off.hint")}</Muted>
        </div>
      </Card>
      {open && <WriteOffSheet onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Перед проклейкой банка весила меньше, чем в прошлый раз. На полотно эта разница не идёт. */
const isGlueFix = (w: WriteOff) => (w.type === "canvas.glue" || w.type === "canvas.unframe") && !w.canvas_id;

/** Почему списано: причина или работа, а после двоеточия ковёр, полотно и комментарий. */
function reasonText(s: State, w: WriteOff): string {
  const rug = s.rugs.find((r) => r.id === w.rug_id),
    canvas = s.canvases.find((c) => c.id === w.canvas_id);
  return [
    w.reason ? t(`off.reason.${w.reason}`) : t(isGlueFix(w) ? "off.glueFix" : (`off.${w.type}` as Key)),
    rug ? `«${rug.name}»` : canvas && t("home.canvas", { n: canvas.number }).toLowerCase(),
    w.comment,
  ]
    .filter(Boolean)
    .join(": ");
}

function WriteOffRow({ entry: w }: { entry: WriteOff }) {
  const { s } = useApp();
  const { kind, name, yarn } = productOf(s, w),
    manual = isManual(w);
  return (
    <Row>
      <IconTile icon={kindIcon[kind]} tone={manual ? "accent" : undefined} />
      <div className="min-w-0 flex-1 break-words">
        <ProductName name={name} yarn={yarn} />
        <div className="text-sm">{reasonText(s, w)}</div>
        <div className="text-xs text-muted">
          {day(w.date ?? w.at)} · {w.user} ·{" "}
          <span className={manual ? "text-accent" : ""}>{t(manual ? "off.manual" : "off.auto")}</span>
        </div>
      </div>
      <span className="whitespace-nowrap font-bold">−{usedQty(kind, w.qty)}</span>
    </Row>
  );
}
