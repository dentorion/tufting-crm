import { FilterX, Hand, List, Package, PackageMinus, Spool } from "lucide-react";
import { useState } from "react";
import type { Kind } from "../../../shared/domain";
import type { WriteOff } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, usedQty } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { isInPeriod } from "../../lib/period";
import { BUY_KINDS, productOf, writeOffDay, writeOffRecords } from "../../lib/stock";
import { isManual, reasonText } from "../../lib/writeoffs";
import {
  Button,
  Card,
  Chips,
  IconTile,
  KindOptions,
  Muted,
  PeriodFilter,
  ProductName,
  Row,
  Select,
  Title,
  useParts,
} from "../../ui";
import { WriteOffSheet } from "./WriteOffSheet";

type Source = "all" | "auto" | "manual";

/** Вкладка «Списания»: весь расход со склада, ручной и в работе. */
export function WriteOffs() {
  const { s } = useApp();
  const [source, setSource] = useState<Source>("all"),
    [kind, setKind] = useState<Kind | "">(""),
    [period, setPeriod] = useState(""),
    [open, setOpen] = useState(false);
  const found = s.writeoffs.filter(
    (w) => (!kind || productOf(s, w).kind === kind) && isInPeriod(writeOffDay(w), period),
  );
  const records = writeOffRecords(found).sort(
    ([a], [b]) => writeOffDay(b).localeCompare(writeOffDay(a)) || b.seq - a.seq,
  );
  const lists: Record<Source, WriteOff[][]> = {
    all: records,
    auto: records.filter(([w]) => !isManual(w)),
    manual: records.filter(([w]) => isManual(w)),
  };
  const list = lists[source],
    name = (k: Source) => t("off.count", { name: t(`off.${k}`), n: lists[k].length });
  const { shown, more } = useParts(list, { resetOn: `${source} ${kind} ${period}` });
  const isFiltered = source !== "all" || kind || period;
  const resetFilters = () => {
    setSource("all");
    setKind("");
    setPeriod("");
  };
  return (
    <div className="space-y-4">
      <Button primary icon={PackageMinus} className="w-full md:w-auto" onClick={() => setOpen(true)}>
        {t("off.add")}
      </Button>
      <div className="space-y-4 pb-4">
        {/* Chips рисует сетку в две колонки, а здесь на телефоне нужны три. */}
        <div className="max-md:grid max-md:grid-cols-3 max-md:gap-3 max-md:*:contents">
          <Chips
            spaced
            value={source}
            onChange={setSource}
            items={[
              ["all", name("all"), List],
              ["auto", name("auto"), Spool],
              ["manual", name("manual"), Hand],
            ]}
          />
        </div>
        <div className="grid gap-3 @half:grid-cols-[1fr_2fr] md:max-w-3xl">
          <Select
            label={t("f.material")}
            icon={kind ? kindIcon[kind] : Package}
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind | "")}
          >
            <option value="">{t("off.allKinds")}</option>
            <KindOptions kinds={BUY_KINDS} />
          </Select>
          <PeriodFilter days={s.writeoffs.map(writeOffDay)} value={period} onChange={setPeriod} />
        </div>
      </div>
      <Card>
        <Title icon={PackageMinus}>{t("off.title")}</Title>
        {shown.map((items) => (
          <WriteOffRow key={items[0].seq} items={items} />
        ))}
        {!list.length && (
          <div className="mt-3 space-y-3">
            <Muted>{t(isFiltered ? "filter.none" : "off.none")}</Muted>
            {isFiltered && (
              <Button icon={FilterX} onClick={resetFilters}>
                {t("filter.reset")}
              </Button>
            )}
          </div>
        )}
        {more}
        <div className="mt-3">
          <Muted>{t("off.hint")}</Muted>
        </div>
      </Card>
      {open && <WriteOffSheet onClose={() => setOpen(false)} />}
    </div>
  );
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
