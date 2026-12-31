import { ArrowLeftRight, Image as ImageIcon, Package, Warehouse } from "lucide-react";
import type { ReactNode } from "react";
import {
  enoughFor,
  isEmptyStock,
  movement,
  stockValue,
  supplies,
  type Supply,
  yarnLeft,
} from "../../../../shared/stockReport";
import { modelTitle, yarnTitle } from "../../../../shared/yarn";
import { type Key, t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { boughtAmount, daysUntil, pieces, signedZl, today, weight, zl } from "../../../lib/format";
import { fromReport, links, type RugView, rugPlace } from "../../../lib/links";
import { daysOf } from "../../../lib/period";
import {
  kindName,
  isOnePrice,
  listedSum,
  listingsOf,
  lowestPrice,
  planLine,
  rugsAt,
  stepName,
  writeOffDay,
} from "../../../lib/stock";
import { Card, KindIcon, Muted, NotCounted, ProductName, Title } from "../../../ui";
import { Bars } from "./Bars";
import { Cell } from "./Cell";
import { Fold } from "./Fold";

/** Склад: что есть сейчас и как менялась стоимость материалов. picker: выбор периода, он относится только к движению. */
export function StockReport({ period, picker }: { period: string; picker: ReactNode }) {
  /** Раздел, из которого можно вернуться в этот рапорт. */
  const linkTo = (href: string) => fromReport(href, "", period, "stock");
  return (
    <>
      <Now linkTo={linkTo} />
      <Supplies linkTo={linkTo} />
      <Stages linkTo={linkTo} />
      <Movement period={period} picker={picker} />
    </>
  );
}
type Links = { linkTo: (href: string) => string };

function Now({ linkTo }: Links) {
  const { s } = useApp();
  const value = stockValue(s),
    listed = rugsAt(s, "listed"),
    rugs = rugsAt(s, "ready").length + listed.length,
    { grosz } = listedSum(s),
    // У одного ковра цены на площадках могут быть разные, тогда в сумме наименьшая.
    isOne = listed.every((r) => isOnePrice(listingsOf(s, r))),
    unpriced = listed.filter((r) => lowestPrice(s, r) === null).length,
    low = s.minimums.filter((m) => planLine(s, m).low).length;
  const rugsNote = [
    grosz && t(isOne ? "left.rugsSum" : "left.rugsFrom", { sum: zl(grosz) }),
    unpriced && t("left.noPrice", { n: unpriced }),
  ];
  return (
    <Card>
      <Title icon={Warehouse}>{t("left.main")}</Title>
      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 @max-[20rem]:grid-cols-1 @half:grid-cols-4">
        <Cell label={t("left.materials")} value={zl(value.materials)} note={t("left.byPrice")} />
        <Cell label={t("left.tools")} value={zl(value.tools)} note={t("left.byPrice")} />
        <Cell
          label={t("left.rugs")}
          value={pieces(rugs)}
          note={rugsNote.filter(Boolean).join(", ")}
          href={linkTo(links.rugs(listed.length ? "listed" : "ready"))}
        />
        <Cell
          label={t("left.order")}
          value={s.minimums.length ? pieces(low) : "—"}
          note={!s.minimums.length && t("left.noMinimums")}
          href={linkTo(links.plan)}
        />
      </div>
    </Card>
  );
}

/** Название и три числа. На телефоне название на всю ширину, под ним числа в ряд. */
const ROW = "grid grid-cols-2 gap-x-3 gap-y-2 @min-[22rem]:grid-cols-3 @half:grid-cols-[1.4fr_1fr_1fr_1fr]";
const WIDE = "col-span-full @half:col-span-1";

function Supplies({ linkTo }: Links) {
  const { s } = useApp();
  const list = supplies(s),
    models = yarnLeft(s),
    lines = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  return (
    <Card>
      <Title icon={Package}>{t("report.view.materials")}</Title>
      {isEmptyStock(list) ? (
        <div className="mt-3">
          <Muted>{t("left.empty")}</Muted>
        </div>
      ) : (
        <>
          <Enough list={list} />
          <ul className="mt-2 divide-y divide-line">
            {list.map((x) => (
              <li key={x.kind} className="py-3">
                <div className={ROW}>
                  <h3 className={`flex items-center gap-2 font-semibold ${WIDE}`}>
                    <KindIcon kind={x.kind} className="size-5" />
                    <span className="min-w-0">
                      {kindName(x.kind)}
                      {lines.some((l) => l.kind === x.kind) && <Low />}
                    </span>
                  </h3>
                  <Cell
                    label={t("left.amount")}
                    value={x.kind === "yarn" ? weight(x.amount) : boughtAmount(x.kind, x.amount)}
                    note={x.taken > 0 && t("left.taken", { q: weight(x.taken) })}
                    href={linkTo(links.materials(x.kind))}
                  />
                  <Cell label={t("left.value")} value={x.amount ? zl(x.value) : "—"} />
                  <Cell label={t("left.forRugs")} value={<RugCount rugs={x.rugs} />} />
                </div>
                {x.kind === "yarn" && models.length > 0 && (
                  <>
                    <YarnModels models={models} low={new Set(lines.map((l) => l.yarn?.id))} />
                    <Muted>{t("left.yarnHint")}</Muted>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

const Low = () => <span className="block text-sm font-medium text-accent">{t("left.low")}</span>;

const RugCount = ({ rugs }: Pick<Supply, "rugs">) =>
  rugs === null ? <NotCounted href={links.norms} /> : rugs === Infinity ? t("left.notNeeded") : rugs;

/** Вывод по всем материалам сразу. */
function Enough({ list }: { list: Supply[] }) {
  const enough = enoughFor(list);
  if (!enough)
    return (
      <a href={links.norms} className="mt-3 block text-sm text-accent">
        {t("left.noNorms")}
      </a>
    );
  const names = enough.first.map((kind) => kindName(kind).toLowerCase()).join(", ");
  return (
    <div className="mt-4 rounded-2xl bg-raised p-3">
      <div className="text-lg font-bold">{t("left.enough", { n: enough.rugs })}</div>
      <Muted>{t(enough.rugs ? "left.first" : "left.lacks", { list: names })}</Muted>
    </div>
  );
}

function YarnModels({ models, low }: { models: ReturnType<typeof yarnLeft>; low: Set<string | undefined> }) {
  return (
    <Fold label={t("left.models", { n: models.length })}>
      <div className="mb-2 space-y-4 rounded-2xl bg-raised p-3">
        {models.map(({ yarn, grams, value, colors }) => (
          <section key={yarn.id}>
            <Line name={<h4 className="font-semibold">{modelTitle(yarn)}</h4>}>
              <b>{weight(grams)}</b> · {zl(value)}
            </Line>
            <ul>
              {colors.map((x) => (
                <li key={x.yarn.id}>
                  <Line
                    name={
                      <>
                        <ProductName name={yarnTitle({ ...x.yarn, brand: "", model: "" })} yarn={x.yarn} />
                        {low.has(x.yarn.id) && <Low />}
                      </>
                    }
                  >
                    {weight(x.grams)} · {pieces(x.skeins)}
                  </Line>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Fold>
  );
}
const Line = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div className="flex items-center gap-3 py-1.5 text-sm">
    <div className="min-w-0 flex-1 break-words">{name}</div>
    <div className="whitespace-nowrap">{children}</div>
  </div>
);

/** Ковры, которых ещё не продали и не подарили. Пока ковёр на полотне, его список в «Раме». */
const RUG_STAGES = ["wait_shear", "shearing", "ready", "listed"] as const satisfies RugView[];
const LONGEST_SHOWN = 5;

function Stages({ linkTo }: Links) {
  const { s } = useApp();
  const stages = [
    { key: "tufting", name: t("home.tufting"), size: rugsAt(s, "tufting", "tufted").length, href: links.frames },
    ...RUG_STAGES.map((view) => ({
      key: view,
      name: stepName(s, view),
      size: rugsAt(s, view).length,
      href: links.rugs(view),
    })),
  ];
  // Сначала те, что ждут дольше всех. У кого день неизвестен, те в конце.
  const listed = rugsAt(s, "listed"),
    dated = listed.filter((r) => r.listed_at).sort((a, b) => a.listed_at!.localeCompare(b.listed_at!));
  const longest = [...dated, ...listed.filter((r) => !r.listed_at)].slice(0, LONGEST_SHOWN);
  const now = new Date().toISOString();
  const waited = (since: string) => {
    const days = daysUntil(today(new Date(since)), now);
    return days ? t("hist.days", { n: days }) : t("left.today");
  };
  return (
    <Card>
      <Title icon={ImageIcon}>{t("left.stages")}</Title>
      {stages.some((x) => x.size) ? (
        <Bars items={stages.map((x) => ({ ...x, value: pieces(x.size), href: linkTo(x.href) }))} />
      ) : (
        <div className="mt-3">
          <Muted>{t("left.noRugs")}</Muted>
        </div>
      )}
      {longest.length > 0 && (
        <section className="mt-3 border-t border-line pt-4">
          <h3 className="font-semibold">{t("left.longest")}</h3>
          <ul className="mt-1">
            {longest.map((r) => (
              <li key={r.id}>
                <a href={linkTo(rugPlace(r)!)} className="-mx-2 block rounded-xl px-2 py-1.5 hover:bg-raised">
                  <Line name={r.name}>
                    {r.listed_at ? (
                      <b>{waited(r.listed_at)}</b>
                    ) : (
                      <span className="text-muted">{t("left.noListDay")}</span>
                    )}
                  </Line>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Card>
  );
}

const LINES = ["arrived", "work", "other", "recount"] as const;

/** Из чего сложилась стоимость материалов за период. */
function Movement({ period, picker }: { period: string; picker: ReactNode }) {
  const { s } = useApp();
  const span = { ...daysOf(period), today: today(), dayOf: writeOffDay },
    m = movement(s, span);
  const line = (name: Key, value: number) => (
    <Line key={name} name={t(name)}>
      <span className={value ? "font-semibold" : "text-muted"}>{signedZl(value)}</span>
    </Line>
  );
  const total = (name: Key, value: number) => (
    <div className="flex items-center justify-between gap-3 py-2 font-bold">
      <span>{t(name)}</span>
      <span className="whitespace-nowrap">{value < 0 ? signedZl(value) : zl(value)}</span>
    </div>
  );
  return (
    <Card className="space-y-4">
      <Title icon={ArrowLeftRight}>{t("left.moves")}</Title>
      {picker}
      <div className="divide-y divide-line">
        {total("left.start", m.start)}
        <div className="py-1">
          {LINES.map((name) => line(`left.${name}`, m[name]))}
          {m.rounding !== 0 && line("left.rounding", m.rounding)}
        </div>
        {total(!span.to || span.to >= span.today ? "left.endNow" : "left.end", m.end)}
      </div>
      <div className="space-y-1">
        {(m.start < 0 || m.end < 0) && <Muted>{t("left.negative")}</Muted>}
        {m.uncounted > 0 && <Muted>{t("left.uncounted", { sum: zl(m.uncounted) })}</Muted>}
        <Muted>{t("left.movesHint")}</Muted>
      </div>
    </Card>
  );
}
