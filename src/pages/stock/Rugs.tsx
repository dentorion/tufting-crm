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
import { Fragment, type ReactNode, type Ref, useState } from "react";
import { ENTRY_STEPS, isEntered, isFinished, isShearing } from "../../../shared/domain";
import type { ActionType } from "../../../shared/events";
import { profitOf } from "../../../shared/profit";
import { salesSum } from "../../../shared/report";
import type { Rug, Sale, State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { day, size, zl } from "../../lib/format";
import { inPeriod, links, RUG_VIEWS, rugOrigin, type RugView } from "../../lib/links";
import { isInPeriod, periodName } from "../../lib/period";
import { activeSale, goneOn, goneRugs, isOnePrice, listingsOf, lowestPrice, rugsAt, stepName } from "../../lib/stock";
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
  RugPhoto,
  RugStatus,
  StageIcon,
  Title,
  useArrival,
  useParts,
} from "../../ui";
import { EditRugSheet, RemoveRugSheet } from "../frame/RugForms";
import { EntrySheet } from "./EntrySheet";
import { EditGiftSheet, GiftSheet } from "./GiftSheet";
import { HomeSheet } from "./HomeSheet";
import { ListingSheet } from "./ListingSheet";
import { AddUsage, RugCost } from "./RugCost";
import { ProfitButton, ProfitLines } from "./RugProfit";
import { BackingSheet, SpoilSheet } from "./RugSheets";
import { EditSaleSheet, ReturnSheet, SellSheet } from "./SaleSheets";
import { UsageSheet } from "./UsageSheet";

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
  usage: UsageSheet,
  remove: RemoveRugSheet,
};
type SheetName = keyof typeof sheets;

/** Ковры по этапам. rugId: ковёр, к которому перешли по ссылке или вернулись, список открывается на нём. */
type RugsProps = { view: RugView; onView: (v: RugView) => void; rugId?: string; firstPeriod?: string };
export function Rugs({ view, onView, rugId, firstPeriod = "" }: RugsProps) {
  const { s } = useApp(),
    { error, run } = useRun();
  const [open, setOpen] = useState<{ sheet: SheetName; rug: Rug } | null>(null);
  const [entering, setEntering] = useState(false),
    [period, setPeriod] = useState(firstPeriod);
  // Проданных и подаренных со временем становится много, на остальных этапах ковры надолго не задерживаются.
  const isGoneView = view === "sold" || view === "gifted",
    gone = isGoneView ? goneRugs(s, view) : [],
    found = gone.filter((r) => isInPeriod(goneOn(r), period)),
    parts = useParts(found, { opened: found.findIndex((r) => r.id === rugId), resetOn: `${view} ${period}` });
  const rugs = isGoneView ? parts.shown : rugsAt(s, view);
  const OpenSheet = open && sheets[open.sheet];
  const arrival = useArrival<HTMLElement>(rugId);
  return (
    <>
      <Chips
        value={view}
        onChange={(v) => {
          setPeriod("");
          onView(v);
        }}
        items={RUG_VIEWS.map((k) => [k, `${stepName(s, k)} · ${rugsAt(s, k).length}`, <StageIcon step={k} />])}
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
      {/* items-start: раскрытая карточка не растягивает соседнюю. */}
      <div className="grid items-start gap-3 empty:hidden @half:grid-cols-2">
        {rugs.map((r) => (
          <RugTile
            key={r.id}
            {...arrival(r.id)}
            rug={r}
            view={view}
            period={period}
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
  className?: string;
  rug: Rug;
  view: RugView;
  /** Отбор списка: с ним же вернёмся сюда. */
  period: string;
  onRun: (type: ActionType) => void;
  onOpen: (sheet: SheetName) => void;
};
/** Карточка ковра, одна на все этапы: слева фото, справа название, цена и подробности, внизу действия.
 *  Ведёт туда, где ковёр сделан: в «Архив рам» или на раму. У внесённого без полотна такого места нет. */
function RugTile({ ref, className = "", rug: r, view, period, onRun, onOpen }: RugTileProps) {
  const { s } = useApp();
  const [isProfitOpen, setProfitOpen] = useState(false),
    profit = profitOf(s, r);
  const canvas = s.canvases.find((c) => c.id === r.canvas_id),
    sale = activeSale(s, r),
    href = rugOrigin(r, canvas);
  const made = [size(r), canvas && t("rug.canvas", { n: canvas.number })].filter(Boolean).join(" · "),
    note = view === "gifted" ? r.gift_comment : sale && saleCosts(sale);
  return (
    <article
      ref={ref}
      className={`relative flex min-w-0 flex-col gap-3 rounded-3xl bg-surface p-4 shadow-sm transition-colors has-[a[data-origin]:active]:bg-raised has-[a[data-origin]:hover]:bg-raised/60 ${className}`}
    >
      <div className="flex items-start gap-4">
        <RugPhoto large rug={r} />
        <div className="min-w-0 flex-1 text-sm text-muted">
          <h3 title={r.name} className="line-clamp-2 break-words text-lg font-semibold leading-6 text-ink">
            {href ? (
              <a
                data-origin
                href={href}
                // Этап выбирают кнопками, в адресе его нет. Запоминаем, чтобы «Назад» открыл этот же список.
                onClick={() => history.replaceState(null, "", inPeriod(links.rugs(view, r.id), period))}
                // Нажимается вся карточка. Кнопки стоят в разметке позже, поэтому они поверх.
                className="outline-none! before:absolute before:inset-0 before:rounded-3xl focus-visible:before:outline-2 focus-visible:before:outline-accent"
              >
                {r.name}
              </a>
            ) : (
              r.name
            )}
          </h3>
          {view === "listed" && <Offer rug={r} onEdit={() => onOpen("listing")} />}
          {sale && (
            <>
              <div className="flex flex-wrap items-baseline gap-x-3">
                <Price good>{zl(sale.price)}</Price>
                {profit && (
                  <ProfitButton profit={profit} isOpen={isProfitOpen} onToggle={() => setProfitOpen(!isProfitOpen)} />
                )}
              </div>
              <div className="break-words">
                {[day(sale.sold_on), platformName(s, sale)].filter(Boolean).join(" · ")}
              </div>
            </>
          )}
          {view === "gifted" && r.gifted_on && <div className="mt-1">{day(r.gifted_on)}</div>}
          {made && <div className="mt-0.5">{made}</div>}
          {!isEntered(r) && isFinished(r) && !r.has_backing && (
            <span className="mt-1 inline-block rounded-lg bg-tint px-2 py-0.5 text-xs font-semibold text-accent">
              {t("back.none")}
            </span>
          )}
          <div className="relative mt-2 text-ink empty:hidden">
            <RugStatus rug={r} />
          </div>
          {/* Нажимается 44 px, а строка обычной высоты. */}
          <div className="relative -my-2.5 empty:hidden">
            <RugAds rug={r} />
          </div>
        </div>
        <RugTools rug={r} view={view} onRun={onRun} onOpen={onOpen} />
      </div>
      <div className="break-words text-sm text-muted empty:hidden">
        {profit && (
          // Открывает кнопка рядом с ценой, своей строки у блока нет. details нужен ради плавного раскрытия.
          <details open={isProfitOpen}>
            <summary hidden />
            <ProfitLines profit={profit} />
          </details>
        )}
        {note && <div>{note}</div>}
        <RugCost rug={r} onEdit={() => onOpen("usage")} />
      </div>
      <div className="relative mt-auto flex flex-wrap items-center gap-2 empty:hidden">
        <RugButtons rug={r} view={view} onRun={onRun} onOpen={onOpen} />
        <AddUsage rug={r} onClick={() => onOpen("usage")} />
      </div>
    </article>
  );
}

/** Цена заметнее всего, кроме названия. */
const Price = ({ good, children }: { good?: boolean; children: ReactNode }) => (
  <div className={`mt-1 whitespace-nowrap text-xl font-bold leading-7 ${good ? "text-good" : "text-ink"}`}>
    {children}
  </div>
);

/** Цена и площадки. Нет ни того, ни другого: одна подсказка, она же открывает окно. */
function Offer({ rug, onEdit }: { rug: Rug; onEdit: () => void }) {
  const { s } = useApp();
  const price = lowestPrice(s, rug),
    list = listingsOf(s, rug);
  if (price === null && !list.some((x) => x.platform))
    return (
      <button type="button" onClick={onEdit} className="relative -my-1.5 min-h-11 text-left hover:text-accent">
        {t("rug.noOffer")}
      </button>
    );
  return (
    <>
      {price === null ? (
        <div className="mt-1">{t("rug.noPrice")}</div>
      ) : (
        <Price>{isOnePrice(list) ? zl(price) : t("rug.priceFrom", { p: zl(price) })}</Price>
      )}
      {list.some((x) => x.platform) && <div className="break-words">{places(s, rug)}</div>}
    </>
  );
}

type RugActionsProps = Omit<RugTileProps, "ref" | "period">;
/** Справа сверху вниз: «⋯» с редкими действиями и правка продажи или подарка. */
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
    <div className="relative -mt-2.5 flex shrink-0 flex-col gap-1 *:m-0!">
      <Menu label={`${t("frame.more")}: ${r.name}`} items={rare} />
      {view === "sold" && <IconButton boxed icon={Pencil} label={t("sale.edit")} onClick={() => onOpen("sale")} />}
      {view === "gifted" && (
        <IconButton boxed icon={Pencil} label={t("gift.edit")} onClick={() => onOpen("giftEdit")} />
      )}
    </div>
  );
}

const PILL = "rounded-full!";
/** Главное действие этапа и второе. */
function RugButtons({ rug: r, view, onRun, onOpen }: RugActionsProps) {
  return (
    <>
      {isShearing(r) && (
        <Button className={PILL} soft icon={PackageCheck} onClick={() => onOpen("backing")}>
          {t("rug.finish")}
        </Button>
      )}
      {view === "wait_shear" && (
        <Button className={PILL} icon={Scissors} onClick={() => onRun("rug.shear")}>
          {t("rug.shear")}
        </Button>
      )}
      {view === "ready" && (
        <Button className={PILL} soft icon={Store} onClick={() => onOpen("listing")}>
          {t("rug.list")}
        </Button>
      )}
      {r.stage === "ready" && (
        <Button className={PILL} soft={view === "listed"} icon={BadgeCheck} onClick={() => onOpen("sell")}>
          {t("rug.sell")}
        </Button>
      )}
      {view === "sold" && (
        <Button className={PILL} icon={PackageX} onClick={() => onOpen("return")}>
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

const platformName = (s: State, x: Sale) => s.platforms.find((p) => p.id === x.platform)?.name;
/** Комиссия, доставка и комментарий одной строкой. Пустое пропускаем. */
const saleCosts = (x: Sale) =>
  [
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
            <Muted>{[platformName(s, x), saleCosts(x)].filter(Boolean).join(" · ")}</Muted>
            {x.return_comment && <div className="text-sm font-normal">{x.return_comment}</div>}
          </div>
          <span className="whitespace-nowrap font-bold text-muted line-through">{zl(x.price)}</span>
        </Row>
      ))}
      {more}
    </Card>
  );
}
