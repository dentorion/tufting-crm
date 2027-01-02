import { ArrowDownWideNarrow, Columns4, FilterX, PackageMinus, PackageOpen, Plus, Scale, Search } from "lucide-react";
import { useState } from "react";
import { type Kind, type MaterialKind, PLAN_SCRAP_G, RUG_KINDS } from "../../../shared/domain";
import type { Material, Yarn } from "../../../shared/types";
import { yarnName } from "../../../shared/yarn";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { num, qty, WHOLE } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock, knownYarns, outOfStock, yarnsGone } from "../../lib/stock";
import {
  foundByColor,
  leftovers,
  savedMini,
  saveMini,
  savedOrder,
  saveOrder,
  SHELF_ORDERS,
  shelfGroups,
  type ShelfOrder,
} from "../../lib/yarnShelf";
import {
  Button,
  Cabinet,
  Card,
  Chips,
  Confirm,
  Field,
  KindIcon,
  Muted,
  Note,
  Select,
  Sheet,
  SmallButton,
  YarnSelect,
} from "../../ui";
import { GlueShelf } from "./GlueShelf";
import { OutOfStock } from "./OutOfStock";
import { RecountSheet } from "./RecountSheet";
import { StockRow } from "./StockRow";
import { useStockSheets } from "./useStockSheets";
import { WriteOffSheet } from "./WriteOffSheet";
import { YarnInWork } from "./YarnInWork";
import { YarnSheet } from "./YarnSheet";

/** onlyLeft: пряжа показана не вся, а только остатки. onAll: снять этот отбор. */
type ShelfFilter = { onlyLeft: boolean; onAll: () => void };
type MaterialsProps = ShelfFilter & { kind: Kind; onKind: (k: Kind) => void };
export function Materials({ kind, onKind, ...filter }: MaterialsProps) {
  return (
    <>
      <Chips value={kind} onChange={onKind} items={RUG_KINDS.map((k) => [k, t(`kind.${k}`), <KindIcon kind={k} />])} />
      <hr className="border-line" />
      {kind === "yarn" ? <YarnShelf {...filter} /> : kind === "glue" ? <GlueShelf /> : <MaterialList kind={kind} />}
    </>
  );
}

/** Материалы или инструменты одного вида с остатком и кнопкой списания. У клея-спрея ещё и отметка, что банка закончилась. */
export function MaterialList({ kind }: { kind: MaterialKind }) {
  const { s, act } = useApp();
  const { buttons, sheet } = useStockSheets(kind),
    [empty, setEmpty] = useState<Material | null>(null);
  const list = inStock(s, kind),
    // Инструмент не расходуется: списали старый, значит, он просто больше не нужен.
    out = kind === "tool" ? [] : outOfStock(s, kind);
  return (
    <>
      <Card>
        {!list.length && <Muted>{t(out.length ? "stock.none" : "empty")}</Muted>}
        {list.map((m) => (
          <StockRow key={m.id} kind={kind} title={m.name} buttons={buttons(m)}>
            <div className="flex flex-wrap items-center gap-x-3">
              <span className="text-lg font-bold">{qty(kind, m.qty)}</span>
              {kind === "spray" && (
                <SmallButton icon={kindIcon.spray} text={t("spray.empty")} onClick={() => setEmpty(m)} />
              )}
            </div>
          </StockRow>
        ))}
      </Card>
      <OutOfStock kind={kind} items={out} />
      {empty && (
        <Confirm
          icon={kindIcon.spray}
          title={t("spray.emptyTitle", { name: empty.name })}
          submit={t("spray.emptySubmit")}
          onClose={() => setEmpty(null)}
          onConfirm={() => act("spray.empty", { material_id: empty.id })}
        >
          <Note>{t("spray.emptyHint")}</Note>
        </Confirm>
      )}
      {sheet}
    </>
  );
}

function YarnShelf({ onlyLeft, onAll }: ShelfFilter) {
  const { s } = useApp();
  const [open, setOpen] = useState<"add" | "writeOff" | "recount" | null>(null),
    [yarn, setYarn] = useState<Yarn>(),
    [isMini, setMini] = useState(savedMini),
    [order, setOrder] = useState(savedOrder),
    [query, setQuery] = useState("");
  const onShelf = s.yarns.filter((y) => s.skeins.some((k) => k.yarn_id === y.id && k.state === "shelf")),
    isEmpty = !onShelf.length,
    isSearching = query.trim() !== "";
  const gone = foundByColor(yarnsGone(s), query, (y) => y.color),
    yarns = onlyLeft ? leftovers(s.yarns, s.skeins) : s.yarns,
    isFound = shelfGroups(yarns, s.skeins, order, query).length > 0;
  return (
    <>
      {!isEmpty && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-2 sm:gap-3 md:max-w-xl">
          <Select
            label={t("shelf.order")}
            icon={ArrowDownWideNarrow}
            value={order}
            onChange={(e) => {
              const next = e.target.value as ShelfOrder;
              saveOrder(next);
              setOrder(next);
            }}
          >
            {SHELF_ORDERS.map((x) => (
              <option key={x} value={x}>
                {t(`shelf.${x}`)}
              </option>
            ))}
          </Select>
          <Field
            label={t("shelf.search")}
            icon={Search}
            type="search"
            // Бывают номера с буквами, тогда нужна обычная клавиатура.
            inputMode={[...onShelf, ...yarnsGone(s)].every((y) => /^\d*$/.test(y.color)) ? "numeric" : undefined}
            required={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            soft={isMini}
            icon={Columns4}
            title={t("shelf.mini")}
            aria-label={t("shelf.mini")}
            aria-pressed={isMini}
            className="min-h-12 self-end px-3.5"
            onClick={() => {
              saveMini(!isMini);
              setMini(!isMini);
            }}
          />
        </div>
      )}
      <Card>
        {knownYarns(s).length ? (
          <>
            {onlyLeft && (
              <div className="mb-4">
                <Button soft icon={FilterX} onClick={onAll}>
                  {t("shelf.onlyLeft", { g: PLAN_SCRAP_G })}
                </Button>
              </div>
            )}
            {onlyLeft && !yarns.length && <Muted>{t("shelf.noLeft")}</Muted>}
            {isEmpty && <Muted>{t("stock.none")}</Muted>}
            {isSearching && !isFound && <Muted>{t(gone.length ? "shelf.gone" : "shelf.notFound")}</Muted>}
            <Cabinet yarns={yarns} skeins={s.skeins} order={order} query={query} mini={isMini} onOpen={setYarn} />
            <div className="mt-4 flex flex-wrap gap-x-2">
              <SmallButton icon={Plus} text={t("yarn.addOpen")} onClick={() => setOpen("add")} />
              {!isEmpty && <SmallButton icon={PackageMinus} text={t("off.do")} onClick={() => setOpen("writeOff")} />}
              <SmallButton
                icon={Scale}
                text={t("recount.short")}
                label={t("recount.do")}
                onClick={() => setOpen("recount")}
              />
            </div>
          </>
        ) : (
          <Muted>{t("empty")}</Muted>
        )}
      </Card>
      <YarnInWork />
      <OutOfStock
        isOpen={isSearching && !isFound}
        kind="yarn"
        items={gone.map((yarn) => ({ id: yarn.id, name: yarnName(yarn), yarn }))}
      />
      {open === "add" && <AddOpenSheet onClose={() => setOpen(null)} />}
      {open === "writeOff" && <WriteOffSheet target={{ kind: "yarn" }} onClose={() => setOpen(null)} />}
      {open === "recount" && <RecountSheet kind="yarn" onClose={() => setOpen(null)} />}
      {yarn && <YarnSheet yarn={yarn} onClose={() => setYarn(undefined)} />}
    </>
  );
}

/** Начатый моток, которого ещё нет в учёте. */
function AddOpenSheet({ onClose }: { onClose: () => void }) {
  const { s, act } = useApp();
  const yarns = knownYarns(s),
    [picked, setPicked] = useState(yarns[0]?.id ?? "");
  return (
    <Sheet
      icon={PackageOpen}
      submitIcon={Plus}
      title={t("yarn.addOpen")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) => act("yarn.add_open", { yarn_id: picked, weight_g: num(f.w) })}
    >
      <Note>{t("yarn.addOpenHint")}</Note>
      <YarnSelect yarns={yarns} value={picked} onPick={setPicked} />
      <Field label={t("yarn.weight")} name="w" scale={WHOLE} />
    </Sheet>
  );
}
