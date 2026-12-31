import { FilterX, Hand, List, Package, PackageMinus, Spool, Undo2 } from "lucide-react";
import { useState } from "react";
import { type Kind, KINDS } from "../../../shared/domain";
import type { Rug, WriteOff } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { day, usedQty } from "../../lib/format";
import { purchaseKind } from "../../lib/links";
import { isInPeriod } from "../../lib/period";
import { homeRugs, productOf, writeOffDay, writeOffRecords } from "../../lib/stock";
import { isManual, reasonText } from "../../lib/writeoffs";
import {
  Button,
  Card,
  Chips,
  KindIcon,
  KindOptions,
  KindTile,
  Muted,
  PeriodFilter,
  ProductName,
  Row,
  RugPhoto,
  Select,
  Title,
  useArrival,
  useParts,
} from "../../ui";
import { HomeReturnSheet } from "./HomeSheet";
import { AddUsage, RugCost } from "./RugCost";
import { UsageSheet } from "./UsageSheet";
import { WriteOffSheet } from "./WriteOffSheet";

type Source = "all" | "auto" | "manual";
/** Строка журнала: материалы одного действия или ковёр, который оставили себе. */
type Entry = { seq: number; day: string; isManual: boolean } & (
  { items: WriteOff[]; rug?: undefined } | { rug: Rug; user: string }
);

/** Вкладка «Списания»: весь расход со склада, ручной и в работе. link: вид материала или ковёр, взятый домой, на котором откроется список. */
export function WriteOffs({ link, firstPeriod = "" }: { link?: string; firstPeriod?: string }) {
  const { s } = useApp();
  const [source, setSource] = useState<Source>("all"),
    [kind, setKind] = useState<Kind | "">(() => purchaseKind(link) ?? ""),
    [period, setPeriod] = useState(firstPeriod),
    [open, setOpen] = useState(false),
    [returning, setReturning] = useState<Rug | null>(null),
    [stating, setStating] = useState<Rug | null>(null);
  const found = s.writeoffs.filter((w) => !kind || productOf(s, w).kind === kind),
    materials = writeOffRecords(found).map((items): Entry => {
      const [w] = items;
      return { seq: w.seq, day: writeOffDay(w), isManual: isManual(w), items };
    }),
    rugs = homeRugs(s).map(({ rug, seq, user }): Entry => ({ seq, day: rug.home_on!, isManual: true, rug, user }));
  // Ковёр не материал: когда выбран вид материала, его в списке нет.
  const entries = [...materials, ...(kind ? [] : rugs)]
    .filter((x) => isInPeriod(x.day, period))
    .sort((a, b) => b.day.localeCompare(a.day) || b.seq - a.seq);
  const lists: Record<Source, Entry[]> = {
    all: entries,
    auto: entries.filter((x) => !x.isManual),
    manual: entries.filter((x) => x.isManual),
  };
  const list = lists[source],
    name = (k: Source) => t("off.count", { name: t(`off.${k}`), n: lists[k].length });
  const { shown, more } = useParts(list, {
      opened: list.findIndex((x) => x.rug && x.rug.id === link),
      resetOn: `${source} ${kind} ${period}`,
    }),
    arrival = useArrival<HTMLDivElement>(link);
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
            icon={kind ? <KindIcon kind={kind} /> : Package}
            value={kind}
            onChange={(e) => setKind(e.target.value as Kind | "")}
          >
            <option value="">{t("off.allKinds")}</option>
            <KindOptions kinds={KINDS} />
          </Select>
          <PeriodFilter
            days={[...s.writeoffs.map(writeOffDay), ...rugs.map((x) => x.day)]}
            value={period}
            onChange={setPeriod}
          />
        </div>
      </div>
      <Card>
        <Title icon={PackageMinus}>{t("off.title")}</Title>
        {shown.map((x) =>
          x.rug ? (
            <Row key={x.rug.id} {...arrival(x.rug.id)}>
              <HomeEntry
                rug={x.rug}
                user={x.user}
                onReturn={() => setReturning(x.rug)}
                onUsage={() => setStating(x.rug)}
              />
            </Row>
          ) : (
            <WriteOffRow key={x.seq} items={x.items} />
          ),
        )}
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
      {stating && <UsageSheet rug={stating} onClose={() => setStating(null)} />}
      {returning && <HomeReturnSheet rug={returning} onClose={() => setReturning(null)} />}
    </div>
  );
}

const ManualMark = () => (
  <span className="rounded-md bg-tint px-1.5 py-0.5 font-medium text-accent">{t("off.manual")}</span>
);

/** Ковёр, который оставили себе. */
type HomeEntryProps = { rug: Rug; user: string; onReturn: () => void; onUsage: () => void };
function HomeEntry({ rug, user, onReturn, onUsage }: HomeEntryProps) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-3">
        <RugPhoto rug={rug} />
        <div className="min-w-0 flex-1 space-y-1 break-words">
          <div>{rug.name}</div>
          <div className="text-sm">{[t("archive.home"), rug.home_comment].filter(Boolean).join(": ")}</div>
          <div className="text-xs text-muted">
            {day(rug.home_on!)} · {user} · <ManualMark />
          </div>
        </div>
        <Button icon={Undo2} onClick={onReturn}>
          {t("home.return")}
        </Button>
      </div>
      <Muted>
        <RugCost rug={rug} onEdit={onUsage} />
      </Muted>
      <AddUsage rug={rug} onClick={onUsage} />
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
      <KindTile kind={productOf(s, w).kind} />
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
          {day(w.date ?? w.at)} · {w.user} · {manual ? <ManualMark /> : t("off.auto")}
        </div>
      </div>
    </Row>
  );
}
