import {
  BadgeCheck,
  FilterX,
  Gift,
  Grid2x2,
  House,
  PackageCheck,
  PackageX,
  Pencil,
  Plus,
  Scissors,
  Store,
  Trash2,
  Undo2,
} from "lucide-react";
import { Fragment, useEffect, type Ref, useRef, useState } from "react";
import { ENTRY_STEPS, isEntered, isFinished, isShearing } from "../../../shared/domain";
import type { ActionType } from "../../../shared/events";
import type { Rug, Sale, State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { day, size, zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { links, RUG_VIEWS, rugOrigin, type RugView } from "../../lib/links";
import { isInPeriod, periodName } from "../../lib/period";
import {
  activeSale,
  goneOn,
  goneRugs,
  isOnePrice,
  listingsOf,
  lowestPrice,
  rugsAt,
  salesSum,
  stepName,
} from "../../lib/stock";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  IconButton,
  Menu,
  Muted,
  PeriodFilter,
  Row,
  RugAds,
  RugStatus,
  Title,
  useParts,
} from "../../ui";
import { EditRugSheet, RemoveRugSheet } from "../frame/RugForms";
import { EntrySheet } from "./EntrySheet";
import { EditGiftSheet, GiftSheet } from "./GiftSheet";
import { HomeSheet } from "./HomeSheet";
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
  gift: GiftSheet,
  giftEdit: EditGiftSheet,
  home: HomeSheet,
  remove: RemoveRugSheet,
};
type SheetName = keyof typeof sheets;

/** Ковры по этапам. rugId: ковёр, с которого уходили в архив, список открывается на нём. */
type RugsProps = { view: RugView; onView: (v: RugView) => void; rugId?: string };
export function Rugs({ view, onView, rugId }: RugsProps) {
  const { s } = useApp(),
    { error, run } = useRun();
  const [open, setOpen] = useState<{ sheet: SheetName; rug: Rug } | null>(null);
  const [entering, setEntering] = useState(false),
    [period, setPeriod] = useState("");
  // Проданных и подаренных со временем становится много, на остальных этапах ковры надолго не задерживаются.
  const isGoneView = view === "sold" || view === "gifted",
    gone = isGoneView ? goneRugs(s, view) : [],
    found = gone.filter((r) => isInPeriod(goneOn(r), period)),
    parts = useParts(found, { opened: found.findIndex((r) => r.id === rugId), resetOn: `${view} ${period}` });
  const rugs = isGoneView ? parts.shown : rugsAt(s, view);
  const OpenSheet = open && sheets[open.sheet];
  const returnedTo = useRef<HTMLElement>(null);
  useEffect(() => {
    returnedTo.current?.scrollIntoView({ block: "center" });
  }, [rugId]);
  return (
    <>
      <Chips
        value={view}
        onChange={(v) => {
          setPeriod("");
          onView(v);
        }}
        items={RUG_VIEWS.map((k) => [k, `${stepName(s, k)} · ${rugsAt(s, k).length}`, stageIcon[k]])}
      />
      <ErrorText>{error}</ErrorText>
      <Button className="w-full md:w-auto" icon={Plus} onClick={() => setEntering(true)}>
        {t("rug.enter")}
      </Button>
      {isGoneView && gone.length > 1 && (
        <Card className="grid gap-4">
          <div className="md:max-w-3xl">
            <PeriodFilter days={gone.map(goneOn).filter(Boolean)} value={period} onChange={setPeriod} />
          </div>
          <div className="text-sm text-muted">
            {t(`gone.${view}`, { period: periodName(period) })}:{" "}
            {view === "sold" ? (
              <>
                <span className="whitespace-nowrap text-lg font-bold text-good">{zl(salesSum(found))}</span>{" "}
                <span className="whitespace-nowrap">· {t("gone.count", { n: found.length })}</span>
              </>
            ) : (
              <b className="text-ink">{found.length}</b>
            )}
          </div>
        </Card>
      )}
      {!rugs.length && (
        <Card>
          <Muted>{t(period ? "filter.none" : "empty")}</Muted>
          {period && (
            <Button className="mt-3" icon={FilterX} onClick={() => setPeriod("")}>
              {t("filter.reset")}
            </Button>
          )}
        </Card>
      )}
      <div className="grid gap-3 empty:hidden @half:grid-cols-2">
        {rugs.map((r) => (
          <RugTile
            key={r.id}
            ref={r.id === rugId ? returnedTo : undefined}
            rug={r}
            view={view}
            onRun={(type) => run(type, { rug_id: r.id })}
            onOpen={(sheet) => setOpen({ sheet, rug: r })}
          />
        ))}
      </div>
      {isGoneView && parts.more}
      {view === "sold" && <Returns />}
      {entering && (
        <EntrySheet first={ENTRY_STEPS.find((x) => x === view) ?? "listed"} onClose={() => setEntering(false)} />
      )}
      {open && OpenSheet && <OpenSheet rug={open.rug} onClose={() => setOpen(null)} />}
    </>
  );
}

type RugTileProps = {
  ref?: Ref<HTMLElement>;
  rug: Rug;
  view: RugView;
  onRun: (type: ActionType) => void;
  onOpen: (sheet: SheetName) => void;
};
/** Карточка ковра. Ведёт туда, где он сделан: в «Архив рам» или на раму. У внесённого без полотна такого места нет. */
function RugTile({ ref, rug: r, view, onRun, onOpen }: RugTileProps) {
  const { s } = useApp();
  const canvas = s.canvases.find((c) => c.id === r.canvas_id),
    sale = activeSale(s, r),
    href = rugOrigin(r, canvas);
  const facts = [
    [size(r), canvas && t("rug.canvas", { n: canvas.number })].filter(Boolean).join(" · "),
    canvas ? t("rug.cost", { c: zl(r.cost) }) : <span title={t("rug.noCostWhy")}>{t("rug.noCost")}</span>,
    view === "listed" && places(s, r),
    view === "gifted" && r.gift_comment,
    sale && saleInfo(s, sale),
  ].filter(Boolean);
  return (
    <article
      ref={ref}
      className="relative flex min-w-0 flex-col gap-3 rounded-2xl border border-line bg-surface p-4 transition has-[a[data-origin]:hover]:border-muted"
    >
      <div className="flex items-start gap-3">
        <div
          aria-hidden
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-lg font-semibold text-accent"
        >
          {[...r.name][0].toUpperCase()}
        </div>
        <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-2">
          <h3 title={r.name} className="line-clamp-3 min-w-0 break-words text-lg font-semibold leading-snug">
            {href ? (
              <a
                data-origin
                href={href}
                // Этап выбирают кнопками, в адресе его нет. Запоминаем, чтобы «Назад» открыл этот же список.
                onClick={() => history.replaceState(null, "", links.rugs(view, r.id))}
                // Нажимается вся карточка. Кнопки стоят в разметке позже, поэтому они поверх.
                className="transition before:absolute before:inset-0 before:rounded-2xl hover:text-accent"
              >
                {r.name}
              </a>
            ) : (
              r.name
            )}
          </h3>
          {!isEntered(r) && isFinished(r) && !r.has_backing && (
            <span className="rounded-md bg-tint px-2 py-0.5 text-xs font-semibold text-accent">{t("back.none")}</span>
          )}
        </div>
        <RugTools rug={r} view={view} onRun={onRun} onOpen={onOpen} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1 basis-32 break-words">
          {facts.map((fact, i) => (
            <Muted key={i}>{fact}</Muted>
          ))}
        </div>
        {view === "listed" && <div className="whitespace-nowrap text-lg font-bold">{price(s, r)}</div>}
        {view === "gifted" && r.gifted_on && <Muted>{day(r.gifted_on)}</Muted>}
        {view === "sold" && (
          <div className="whitespace-nowrap text-right text-lg font-bold text-good">
            {zl(r.sold_price!)}
            <Muted>{day(r.sold_on!)}</Muted>
          </div>
        )}
      </div>
      {/* Реклама справа от кнопок, а без них слева. */}
      <div className="relative mt-auto flex flex-wrap items-center gap-2 empty:hidden [&>a:not(:first-child)]:ml-auto">
        <RugStatus rug={r} />
        <RugButtons rug={r} view={view} onRun={onRun} onOpen={onOpen} />
        <RugAds rug={r} />
      </div>
    </article>
  );
}

type RugActionsProps = Omit<RugTileProps, "ref">;
/** Справа от названия: правка продажи или подарка и «⋯» с редкими действиями. */
function RugTools({ rug: r, view, onRun, onOpen }: RugActionsProps) {
  const shearing = isShearing(r);
  const rare = [
    r.stage === "ready" &&
      !isEntered(r) &&
      !r.has_backing && { icon: Grid2x2, label: t("back.glue"), onClick: () => onOpen("backing") },
    view === "listed" && { icon: Store, label: t("rug.relist"), onClick: () => onOpen("listing") },
    view === "listed" && { icon: Undo2, label: t("rug.unlist"), onClick: () => onRun("rug.unlist") },
    r.stage === "ready" && { icon: Gift, label: t("gift.do"), onClick: () => onOpen("gift") },
    view === "ready" && { icon: House, label: t("archive.home"), onClick: () => onOpen("home") },
    { icon: Pencil, label: t("rug.edit"), onClick: () => onOpen("edit") },
    shearing && { icon: Trash2, label: t("spoil.menu"), danger: true, onClick: () => onOpen("spoil") },
    isEntered(r) && { icon: Trash2, label: t("rug.remove"), danger: true, onClick: () => onOpen("remove") },
  ].filter((x) => x !== false);
  return (
    <div className="relative flex min-h-11 shrink-0 items-center">
      {view === "sold" && <IconButton boxed icon={Pencil} label={t("sale.edit")} onClick={() => onOpen("sale")} />}
      {view === "gifted" && (
        <IconButton boxed icon={Pencil} label={t("gift.edit")} onClick={() => onOpen("giftEdit")} />
      )}
      <Menu label={`${t("frame.more")}: ${r.name}`} items={rare} />
    </div>
  );
}

/** Главное действие этапа и второе. */
function RugButtons({ rug: r, view, onRun, onOpen }: RugActionsProps) {
  return (
    <>
      {isShearing(r) && (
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
        <Button icon={PackageX} onClick={() => onOpen("return")}>
          {t("return.do")}
        </Button>
      )}
    </>
  );
}

/** Где выставлен: «Allegro, OLX», а если цены разные, то «Allegro 350,00 zł · OLX 300,00 zł». */
function places(s: State, rug: Rug) {
  const list = listingsOf(s, rug),
    name = (x: (typeof list)[number]) => x.platform?.name ?? t("rug.noPlatform");
  if (!list.length) return t("rug.noPlatform");
  if (isOnePrice(list)) return list.map(name).join(", ");
  // Цена не отрывается от своей площадки, перенос только между ними.
  return list.map((x, i) => (
    <Fragment key={x.id}>
      {i > 0 && " · "}
      <span className="inline-block">
        {name(x)} {x.price === null ? t("rug.noPrice") : zl(x.price)}
      </span>
    </Fragment>
  ));
}
const price = (s: State, rug: Rug) => {
  const price = lowestPrice(s, rug);
  if (price === null) return <Muted>{t("rug.noPrice")}</Muted>;
  const lowest = zl(price);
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
