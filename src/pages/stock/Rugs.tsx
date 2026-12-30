import {
  BadgeCheck,
  ChevronRight,
  Grid2x2,
  PackageCheck,
  PackageX,
  Pencil,
  Scissors,
  Store,
  Trash2,
  Undo2,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { isShearing } from "../../../shared/domain";
import type { Rug, Sale, State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { day, size, zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { links, RUG_VIEWS, rugOrigin, type RugView } from "../../lib/links";
import { activeSale, isOnePrice, listingsOf, lowestPrice, rugsAt, soldRugs, stepName } from "../../lib/stock";
import { Button, Card, Chips, ErrorText, Menu, Muted, Row, RugStatus, Title, useParts } from "../../ui";
import { EditRugSheet } from "../frame/RugForms";
import { ListingSheet } from "./ListingSheet";
import { BackingSheet, SpoilSheet } from "./RugSheets";
import { EditSaleSheet, ReturnSheet, SellSheet } from "./SaleSheets";

const sheets = {
  backing: BackingSheet,
  listing: ListingSheet,
  sell: SellSheet,
  sale: EditSaleSheet,
  return: ReturnSheet,
  spoil: SpoilSheet,
  edit: EditRugSheet,
};
type SheetName = keyof typeof sheets;

/** Ковры по этапам. rugId: ковёр, с которого уходили в архив, список открывается на нём. */
type RugsProps = { view: RugView; onView: (v: RugView) => void; rugId?: string };
export function Rugs({ view, onView, rugId }: RugsProps) {
  const { s } = useApp(),
    { error, run } = useRun();
  const [open, setOpen] = useState<{ sheet: SheetName; rug: Rug } | null>(null);
  const sold = soldRugs(s),
    soldParts = useParts(sold, { opened: sold.findIndex((r) => r.id === rugId) });
  // Проданных со временем становится много, на остальных этапах ковры надолго не задерживаются.
  const rugs = view === "sold" ? soldParts.shown : rugsAt(s, view);
  const OpenSheet = open && sheets[open.sheet];
  const returnedTo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    returnedTo.current?.scrollIntoView({ block: "center" });
  }, [rugId]);
  return (
    <>
      <Chips
        value={view}
        onChange={onView}
        items={RUG_VIEWS.map((k) => [k, `${stepName(s, k)} · ${rugsAt(s, k).length}`, stageIcon[k]])}
      />
      <ErrorText>{error}</ErrorText>
      <Card>
        {!rugs.length && <Muted>{t("empty")}</Muted>}
        {rugs.map((r) => (
          <div
            key={r.id}
            ref={r.id === rugId ? returnedTo : undefined}
            // Название просит себе не меньше 20rem. Если рядом с ним кнопкам тесно, они сами уходят на строку ниже.
            className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-4 first:pt-0 last:border-0 last:pb-0"
          >
            <RugInfo rug={r} view={view} />
            <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
              <RugStatus rug={r} />
              <RugButtons
                rug={r}
                view={view}
                onRun={(type) => run(type, { rug_id: r.id })}
                onOpen={(sheet) => setOpen({ sheet, rug: r })}
              />
            </div>
          </div>
        ))}
        {view === "sold" && soldParts.more}
      </Card>
      {view === "sold" && <Returns />}
      {open && OpenSheet && <OpenSheet rug={open.rug} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Ведёт туда, где ковёр сделан: в «Архив рам» или на раму. */
function RugInfo({ rug: r, view }: { rug: Rug; view: RugView }) {
  const { s } = useApp();
  const canvas = s.canvases.find((c) => c.id === r.canvas_id)!,
    sale = activeSale(s, r);
  return (
    <a
      href={rugOrigin(r, canvas)}
      // Этап выбирают кнопками, в адресе его нет. Запоминаем, чтобы «Назад» открыл этот же список.
      onClick={() => history.replaceState(null, "", links.rugs(view, r.id))}
      className="group flex min-w-0 flex-1 basis-80 items-center gap-3 rounded-xl"
    >
      <div
        aria-hidden
        className="grid size-12 shrink-0 place-items-center rounded-xl bg-tint text-lg font-semibold text-accent"
      >
        {[...r.name][0].toUpperCase()}
      </div>
      {/* На телефоне цене рядом с названием тесно, она встаёт под ним. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-44">
          <div className="flex flex-wrap items-center gap-x-2 text-lg font-semibold leading-snug">
            <span title={r.name} className="line-clamp-2 min-w-0 break-words transition group-hover:text-accent">
              {r.name}
            </span>
            {(r.stage === "ready" || r.stage === "sold") && !r.has_backing && (
              <span className="rounded-md bg-tint px-2 py-0.5 text-xs text-accent">{t("back.none")}</span>
            )}
          </div>
          <Muted>
            {size(r)} · {t("rug.canvas", { n: canvas.number })}
          </Muted>
          <Muted>{t("rug.cost", { c: zl(r.cost) })}</Muted>
          {view === "listed" && <Muted>{places(s, r)}</Muted>}
          {sale && (
            <Muted>
              <span className="break-words">{saleInfo(s, sale)}</span>
            </Muted>
          )}
        </div>
        {view === "listed" && <div className="whitespace-nowrap text-lg font-bold">{price(s, r)}</div>}
        {view === "sold" && (
          <div className="whitespace-nowrap text-lg font-bold text-good sm:text-right">
            {zl(r.sold_price!)}
            <Muted>{day(r.sold_on!)}</Muted>
          </div>
        )}
      </div>
      <ChevronRight aria-hidden className="hidden size-4 shrink-0 text-muted sm:block" />
    </a>
  );
}

/** Что можно сделать с ковром на его этапе: главное, второе и «⋯» с остальным. */
function RugButtons({
  rug: r,
  view,
  onRun,
  onOpen,
}: {
  rug: Rug;
  view: RugView;
  onRun: (type: string) => void;
  onOpen: (sheet: SheetName) => void;
}) {
  const shearing = isShearing(r);
  const rare = [
    r.stage === "ready" && !r.has_backing && { icon: Grid2x2, label: t("back.glue"), onClick: () => onOpen("backing") },
    view === "listed" && { icon: Store, label: t("rug.relist"), onClick: () => onOpen("listing") },
    view === "listed" && { icon: Undo2, label: t("rug.unlist"), onClick: () => onRun("rug.unlist") },
    { icon: Pencil, label: t("rug.edit"), onClick: () => onOpen("edit") },
    shearing && { icon: Trash2, label: t("spoil.menu"), danger: true, onClick: () => onOpen("spoil") },
  ].filter((x) => x !== false);
  return (
    <>
      {shearing && (
        <Button soft icon={PackageCheck} onClick={() => onOpen("backing")}>
          {t("rug.finish")}
        </Button>
      )}
      {view === "wait_shear" && (
        <Button icon={Scissors} onClick={() => onRun("rug.shear")}>
          {t("rug.shear")}
        </Button>
      )}
      {view === "ready" && (
        <Button soft icon={Store} onClick={() => onOpen("listing")}>
          {t("rug.list")}
        </Button>
      )}
      {r.stage === "ready" && (
        <Button soft={view === "listed"} icon={BadgeCheck} onClick={() => onOpen("sell")}>
          {t("rug.sell")}
        </Button>
      )}
      {view === "sold" && (
        <Button icon={Pencil} onClick={() => onOpen("sale")}>
          {t("sale.edit")}
        </Button>
      )}
      {view === "sold" && (
        <Button icon={PackageX} onClick={() => onOpen("return")}>
          {t("return.do")}
        </Button>
      )}
      <div className="px-2 py-2 max-sm:ml-auto">
        <Menu label={`${t("frame.more")}: ${r.name}`} items={rare} />
      </div>
    </>
  );
}

/** Где выставлен: «Allegro, OLX», а если цены разные, то «Allegro 350,00 zł · OLX 300,00 zł». */
function places(s: State, rug: Rug) {
  const list = listingsOf(s, rug),
    name = (x: (typeof list)[number]) => x.platform?.name ?? t("rug.noPlatform");
  if (isOnePrice(list)) return list.map(name).join(", ");
  // Цена не отрывается от своей площадки, перенос только между ними.
  return list.map((x, i) => (
    <Fragment key={x.id}>
      {i > 0 && " · "}
      <span className="inline-block">
        {name(x)} {zl(x.price)}
      </span>
    </Fragment>
  ));
}
const price = (s: State, rug: Rug) => {
  const lowest = zl(lowestPrice(s, rug));
  return isOnePrice(listingsOf(s, rug)) ? lowest : t("rug.priceFrom", { p: lowest });
};

/** Площадка, комиссия, доставка и комментарий одной строкой. Пустое пропускаем. */
const saleInfo = (s: State, x: Sale) =>
  [
    s.platforms.find((p) => p.id === x.platform)?.name,
    x.fee !== null && t("sale.feeLine", { p: zl(x.fee) }),
    x.shipping !== null && t("sale.shippingLine", { p: zl(x.shipping) }),
    x.comment,
  ]
    .filter(Boolean)
    .join(" · ");

/** Продажи, которые вернули. */
function Returns() {
  const { s } = useApp();
  const returned = s.sales.filter((x) => x.returned_on),
    { shown, more } = useParts(returned);
  if (!returned.length) return null;
  return (
    <Card>
      <Title icon={PackageX}>{t("return.list")}</Title>
      {shown.map((x) => (
        <Row key={x.id}>
          <div className="min-w-0 flex-1 break-words font-medium">
            {s.rugs.find((r) => r.id === x.rug_id)!.name}
            <Muted>{t("return.line", { sold: day(x.sold_on), back: day(x.returned_on!) })}</Muted>
            <Muted>{saleInfo(s, x)}</Muted>
            {x.return_comment && <div className="text-sm font-normal">{x.return_comment}</div>}
          </div>
          <span className="whitespace-nowrap font-bold text-muted line-through">{zl(x.price)}</span>
        </Row>
      ))}
      {more}
    </Card>
  );
}
