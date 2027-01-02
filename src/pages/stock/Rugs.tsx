import { FilterX, PackageX, Plus } from "lucide-react";
import { useState } from "react";
import { ENTRY_STEPS } from "../../../shared/domain";
import { salesSum } from "../../../shared/report";
import type { Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { day, zl } from "../../lib/format";
import { links, RUG_VIEWS, type RugView } from "../../lib/links";
import { isInPeriod, periodName } from "../../lib/period";
import { platformName, saleCosts } from "../../lib/sales";
import { goneOn, goneRugs, rugsAt, stepName } from "../../lib/stock";
import {
  Button,
  Card,
  Chips,
  ErrorText,
  Muted,
  PeriodFilter,
  Row,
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
import { BackingSheet, SpoilSheet } from "./RugSheets";
import { RugTile, type SheetName } from "./RugTile";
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
} satisfies Record<SheetName, unknown>;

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
  const hasNone = RUG_VIEWS.every((x) => !rugsAt(s, x).length);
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
          <Muted>{t(hasNone ? "rug.noneYet" : period ? "filter.none" : "empty")}</Muted>
          {hasNone && (
            <a
              href={links.frames}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
            >
              {t("rug.toFrame")}
            </a>
          )}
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
      {/* В обход рамы ковёр вносят редко, поэтому строка тихая и в самом низу. */}
      <button
        type="button"
        onClick={() => setEntering(true)}
        className="flex min-h-11 items-center gap-2 px-1 text-sm text-muted hover:text-ink"
      >
        <Plus aria-hidden className="size-4 shrink-0" />
        {t("rug.enter")}
      </button>
      {entering && (
        <EntrySheet first={ENTRY_STEPS.find((x) => x === view) ?? "wait_shear"} onClose={() => setEntering(false)} />
      )}
      {open && OpenSheet && <OpenSheet rug={open.rug} onClose={() => setOpen(null)} />}
    </>
  );
}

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
