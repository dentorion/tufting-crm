import { BadgeCheck, Grid2x2, PackageCheck, PackageX, Scissors, Store, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { type RugStep, stepOf } from "../../../shared/domain";
import type { Rug, Sale, State } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { day, size, zl } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { stepName } from "../../lib/stock";
import { Button, Card, Chips, ErrorText, Menu, Muted, Row, RugStatus, StatusBadge, Title } from "../../ui";
import { BackingSheet, ListingSheet, ReturnSheet, SellSheet, SpoilSheet } from "./RugSheets";

export type RugView = Exclude<RugStep, "tufting" | "tufted">;
const views: RugView[] = ["wait_shear", "shearing", "ready", "listed", "sold"];

const sheets = {
  backing: BackingSheet,
  listing: ListingSheet,
  sell: SellSheet,
  return: ReturnSheet,
  spoil: SpoilSheet,
};
type SheetName = keyof typeof sheets;

export function Rugs({ view, onView }: { view: RugView; onView: (v: RugView) => void }) {
  const { s } = useApp(),
    { error, run } = useRun();
  const [open, setOpen] = useState<{ sheet: SheetName; rug: Rug } | null>(null);
  const rugs = s.rugs.filter((r) => stepOf(r) === view);
  const OpenSheet = open && sheets[open.sheet];
  return (
    <>
      <Chips
        value={view}
        onChange={onView}
        items={views.map((k) => [
          k,
          `${stepName(s, k)} · ${s.rugs.filter((r) => stepOf(r) === k).length}`,
          stageIcon[k],
        ])}
      />
      <ErrorText>{error}</ErrorText>
      <Card>
        {!rugs.length && <Muted>{t("empty")}</Muted>}
        {rugs.map((r) => (
          <div
            key={r.id}
            className="border-b border-line py-4 first:pt-0 last:border-0 last:pb-0 md:flex md:items-center md:gap-4"
          >
            <RugInfo rug={r} view={view} />
            <div className="mt-3 flex flex-wrap gap-2 empty:hidden md:mt-0 md:justify-end">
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
      </Card>
      {view === "sold" && <Returns />}
      {open && OpenSheet && <OpenSheet rug={open.rug} onClose={() => setOpen(null)} />}
    </>
  );
}

function RugInfo({ rug: r, view }: { rug: Rug; view: RugView }) {
  const { s } = useApp();
  const canvas = s.canvases.find((c) => c.id === r.canvas_id)!,
    sale = s.sales.find((x) => x.rug_id === r.id && !x.returned_on);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div
        aria-hidden
        className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-lg font-semibold text-accent"
      >
        {r.name[0].toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 text-lg font-semibold">
          {r.name}
          <StatusBadge rug={r} />
          {(r.stage === "ready" || r.stage === "sold") && !r.has_backing && (
            <span className="rounded-md bg-accent/15 px-2 py-0.5 text-xs text-accent">{t("back.none")}</span>
          )}
        </div>
        <Muted>
          {size(r)} · {t("rug.canvas", { n: canvas.number })}
        </Muted>
        <Muted>{t("rug.cost", { c: zl(r.cost) })}</Muted>
        {sale && (
          <Muted>
            <span className="break-words">{saleInfo(s, sale)}</span>
          </Muted>
        )}
      </div>
      {view === "listed" && <div className="whitespace-nowrap text-lg font-bold">{zl(r.list_price!)}</div>}
      {view === "sold" && (
        <div className="whitespace-nowrap text-right text-lg font-bold text-good">
          {zl(r.sold_price!)}
          <Muted>{day(r.sold_on!)}</Muted>
        </div>
      )}
    </div>
  );
}

/** Что можно сделать с ковром на его этапе. */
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
  const shearing = view === "wait_shear" || view === "shearing";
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
      {r.stage === "ready" && !r.has_backing && (
        <Button icon={Grid2x2} onClick={() => onOpen("backing")}>
          {t("back.glue")}
        </Button>
      )}
      {view === "ready" && (
        <Button icon={Store} onClick={() => onOpen("listing")}>
          {t("rug.list")}
        </Button>
      )}
      {view === "listed" && (
        <Button icon={Undo2} onClick={() => onRun("rug.unlist")}>
          {t("rug.unlist")}
        </Button>
      )}
      {r.stage === "ready" && (
        <Button icon={BadgeCheck} onClick={() => onOpen("sell")}>
          {t("rug.sell")}
        </Button>
      )}
      {view === "sold" && (
        <Button icon={PackageX} onClick={() => onOpen("return")}>
          {t("return.do")}
        </Button>
      )}
      {shearing && (
        <div className="ml-auto py-2 pr-2 md:ml-0">
          <Menu
            label={`${t("frame.more")}: ${r.name}`}
            items={[{ icon: Trash2, label: t("spoil.menu"), danger: true, onClick: () => onOpen("spoil") }]}
          />
        </div>
      )}
    </>
  );
}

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
  const returned = s.sales.filter((x) => x.returned_on);
  if (!returned.length) return null;
  return (
    <Card>
      <Title icon={PackageX}>{t("return.list")}</Title>
      {returned.map((x) => (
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
    </Card>
  );
}
