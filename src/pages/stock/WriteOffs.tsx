import { Hand, List, Package, PackageMinus, Spool } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { State, WriteOff } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, today, usedQty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { BUY_KINDS, productOf, writeOffRecords } from "../../lib/stock";
import { Button, Card, Chips, IconTile, KindOptions, Muted, ProductName, Row, Select, Title } from "../../ui";
import { WriteOffSheet } from "./WriteOffSheet";

const isManual = (w: WriteOff) => ["stock.writeoff", "stock.recount", "skein.adjust"].includes(w.type);
type Source = "all" | "auto" | "manual";

/** Вкладка «Списания»: весь расход со склада, ручной и в работе. */
export function WriteOffs() {
  const { s } = useApp();
  const [source, setSource] = useState<Source>("all"),
    [kind, setKind] = useState<Kind | "">(""),
    [open, setOpen] = useState(false);
  const shown = s.writeoffs.filter((w) => !kind || productOf(s, w).kind === kind),
    // У списания в работе своей даты нет, есть момент. День считаем в поясе человека, как и показываем.
    dayOf = ([w]: WriteOff[]) => w.date ?? today(new Date(w.at));
  const records = writeOffRecords(shown).sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || b[0].seq - a[0].seq);
  const lists: Record<Source, WriteOff[][]> = {
    all: records,
    auto: records.filter(([w]) => !isManual(w)),
    manual: records.filter(([w]) => isManual(w)),
  };
  const list = lists[source],
    name = (k: Source) => t("off.count", { name: t(`off.${k}`), n: lists[k].length });
  return (
    <div className="space-y-4">
      <Button primary icon={PackageMinus} className="w-full md:w-auto" onClick={() => setOpen(true)}>
        {t("off.add")}
      </Button>
      {/* Chips рисует сетку в две колонки, а здесь на телефоне нужны три. */}
      <div className="max-md:grid max-md:grid-cols-3 max-md:gap-2 max-md:*:contents">
        <Chips
          value={source}
          onChange={setSource}
          items={[
            ["all", name("all"), List],
            ["auto", name("auto"), Spool],
            ["manual", name("manual"), Hand],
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
          <KindOptions kinds={BUY_KINDS} />
        </Select>
      </div>
      <Card>
        <Title icon={PackageMinus}>{t("off.title")}</Title>
        {list.map((items) => (
          <WriteOffRow key={items[0].seq} items={items} />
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

/** Одно действие: что им списали и почему. Общая причина у нескольких материалов написана один раз. */
function WriteOffRow({ items }: { items: WriteOff[] }) {
  const { s } = useApp();
  const [w] = items,
    manual = isManual(w),
    reasons = items.map((x) => reasonText(s, x)),
    isOneReason = new Set(reasons).size === 1;
  return (
    <Row>
      <IconTile icon={kindIcon[productOf(s, w).kind]} tone={manual ? "accent" : undefined} />
      <div className="min-w-0 flex-1 space-y-1 break-words">
        {items.map((x, i) => {
          const { kind, name, yarn } = productOf(s, x);
          return (
            <div key={x.id}>
              <div className="flex items-baseline justify-between gap-3">
                <ProductName name={name} yarn={yarn} />
                <span className="whitespace-nowrap font-bold">−{usedQty(kind, x.qty)}</span>
              </div>
              {!isOneReason && <div className="text-sm">{reasons[i]}</div>}
            </div>
          );
        })}
        {isOneReason && <div className="text-sm">{reasons[0]}</div>}
        <div className="text-xs text-muted">
          {day(w.date ?? w.at)} · {w.user} ·{" "}
          {manual ? (
            <span className="rounded-md bg-tint px-1.5 py-0.5 font-medium text-accent">{t("off.manual")}</span>
          ) : (
            t("off.auto")
          )}
        </div>
      </div>
    </Row>
  );
}
