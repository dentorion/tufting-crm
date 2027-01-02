import { CircleOff, ImageUp, Pipette, Ruler, TriangleAlert, Undo2 } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { MAX_LENGTH } from "../../../shared/domain";
import { sumOf } from "../../../shared/sum";
import type { Canvas } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { area, size } from "../../lib/format";
import { IMAGE_SIDE, pixelsOf, prepareImage } from "../../lib/image";
import { mockupColors } from "../../lib/mockupColors";
import { type FoundRug, guessNames, keepNames, markSpots, rugsFrom, type Spot } from "../../lib/mockupRugs";
import { isSkewed, TOLERANCE, turned } from "../../lib/shapes";
import { rugsOf } from "../../lib/stock";
import { useShapes } from "../../lib/useShapes";
import { Button, Checkbox, Field, IconButton, Muted, Note, Sheet } from "../../ui";
import { BackgroundField } from "./BackgroundField";
import { MirrorIcon } from "./MirrorIcon";
import { MockupPicture, shapeColor } from "./MockupPicture";

type Props = { canvas: Canvas; file: Blob; isSaved?: boolean; onClose: () => void };
/** Проверка макета перед сохранением: где какой ковёр и сколько он занимает. isSaved: макет уже загружен, считаем только площадь. */
export function MockupSheet({ canvas, file, isSaved = false, onClose }: Props) {
  const { s, act, upload } = useApp();
  const known = rugsOf(s, canvas);
  const { found, error, tolerance, changeTolerance, pickBackground, background } = useShapes(file);
  const [mirrored, setMirrored] = useState(false),
    [isCounting, setCounting] = useState(true),
    [isPicking, setPicking] = useState(false),
    [spots, setSpots] = useState<Spot[]>([]),
    [counted, setCounted] = useState(found);
  const uploaded = useRef(isSaved),
    list = useRef<HTMLOListElement>(null),
    top = useRef<HTMLDivElement>(null);
  const image = found?.picture,
    work = image && turned({ width: canvas.work_w_cm, length: canvas.work_l_cm }, image),
    picture = image && work && { image, work };

  // Посчитали заново. Не в useEffect: иначе на один кадр мест и названий разное число, форма пропадает и поле теряет фокус.
  if (found !== counted) {
    setCounted(found);
    if (found && picture)
      setSpots(spots.length ? keepNames(found.shapes, spots) : guessNames(found.shapes, picture, known));
  }

  const isReady = !!picture && spots.length === found.shapes.length,
    rugs = isReady ? rugsFrom(spots, picture, known) : [],
    rest = known.filter((r) => !rugs.some((x) => x.rug === r));
  const change = (i: number, patch: Partial<Spot>) => setSpots(spots.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const willCount = isCounting && rugs.length > 0;

  const save = async () => {
    // Если площадь не записалась, повтор не должен загружать картинку второй раз.
    if (!uploaded.current) {
      await upload(
        `canvases/${canvas.id}/mockup?mirrored=${Number(mirrored)}`,
        await prepareImage(file, IMAGE_SIDE.mockup, mirrored),
      );
      uploaded.current = true;
    }
    if (willCount) {
      const pixels = pixelsOf(image!);
      await act("canvas.areas", {
        canvas_id: canvas.id,
        rugs: rugs.map(({ rug, name, width_cm, length_cm, area_cm2, spots }) => ({
          ...{ rug_id: rug?.id, name, width_cm, length_cm, area_cm2 },
          colors: mockupColors(pixels, found!.owner, spots),
          spots: markSpots(found!, pixels, spots, mirrored),
        })),
      });
    }
  };

  return (
    <Sheet
      icon={isSaved ? Ruler : ImageUp}
      title={`${t(isSaved ? "area.title" : "mockup.title")}: ${t("home.canvas", { n: canvas.number })}`}
      submit={t(willCount ? "area.submit" : "save")}
      disabled={!isReady || (isSaved && !willCount) || (willCount && background.isMissing)}
      onClose={onClose}
      onSubmit={save}
    >
      <div ref={top} aria-live="polite" className="text-center font-medium text-accent empty:absolute">
        {isPicking && t("area.picking")}
      </div>
      {error ? (
        <Note danger icon={TriangleAlert}>
          {error}
        </Note>
      ) : isReady ? (
        <MockupPicture
          found={found}
          mirrored={mirrored}
          rugOf={spots.map((_, i) => {
            const n = isCounting ? rugs.findIndex((r) => r.spots.includes(i)) : -1;
            return n < 0 ? null : n;
          })}
          onPick={(point, spot) => {
            if (isPicking) {
              pickBackground(point);
              setPicking(false);
            } else if (spot) list.current?.children[spot - 1]?.querySelector("input")?.focus();
          }}
        />
      ) : (
        <div role="status" className="grid h-48 animate-pulse place-items-center rounded-xl bg-raised text-muted">
          {t("area.counting")}
        </div>
      )}
      {!isSaved && (
        <>
          <Checkbox
            className="gap-3 rounded-xl bg-raised px-3.5 font-medium"
            checked={mirrored}
            onChange={(e) => setMirrored(e.target.checked)}
          >
            <span className="flex-1">{t("mockup.mirror")}</span>
            <MirrorIcon aria-hidden className="size-[18px] text-muted" />
          </Checkbox>
          <Checkbox
            className="gap-3 rounded-xl bg-raised px-3.5 font-medium"
            checked={isCounting}
            onChange={(e) => setCounting(e.target.checked)}
          >
            <span className="flex-1">{t("area.count")}</span>
            <Ruler aria-hidden className="size-[18px] text-muted" />
          </Checkbox>
        </>
      )}
      {isReady && isCounting && (
        <>
          {isSkewed(picture.work, picture.image) && (
            <Note danger icon={TriangleAlert}>
              {t("area.skewed", { w: canvas.work_w_cm, l: canvas.work_l_cm })}
            </Note>
          )}
          {spots.length > 0 ? (
            <>
              <Muted>{t("area.hint")}</Muted>
              <datalist id="canvas-rugs">
                {known.map((r) => (
                  <option key={r.id} value={r.name} />
                ))}
              </datalist>
              <ol ref={list} className="space-y-3">
                {spots.map((spot, i) => {
                  const n = rugs.findIndex((r) => r.spots.includes(i));
                  return (
                    <SpotRow
                      key={i}
                      number={i + 1}
                      spot={spot}
                      color={shapeColor(n)}
                      rug={rugs[n]}
                      own={rugsFrom([{ ...spot, isOff: false }], picture, [])[0]}
                      onChange={(patch) => change(i, patch)}
                    >
                      {!spot.name.trim() &&
                        rest.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => change(i, { name: r.name })}
                            className="min-h-11 max-w-full truncate rounded-xl border border-line bg-surface px-3 text-sm text-accent"
                          >
                            {r.name}
                          </button>
                        ))}
                    </SpotRow>
                  );
                })}
              </ol>
              <p className="font-medium">
                {t("area.total", {
                  a: area(sumOf(rugs, (r) => r.area_cm2)),
                  all: area(canvas.work_w_cm * canvas.work_l_cm),
                })}
              </p>
              {rest.length > 0 && <Note>{t("area.rest", { rugs: rest.map((r) => `«${r.name}»`).join(", ") })}</Note>}
            </>
          ) : (
            <Note>{t("area.none")}</Note>
          )}
          <details className="rounded-xl bg-raised px-3.5">
            <summary className="flex min-h-12 cursor-pointer items-center font-medium">{t("area.wrong")}</summary>
            <div className="space-y-3 pb-3.5">
              <BackgroundField background={background} />
              <Button
                icon={Pipette}
                aria-pressed={isPicking}
                className="w-full aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:text-accent"
                onClick={() => {
                  setPicking(!isPicking);
                  // Картинка выше кнопки, на телефоне её уже не видно.
                  top.current?.parentElement?.scrollTo({ top: 0 });
                }}
              >
                {t("area.pick")}
              </Button>
              <label className="block text-sm text-muted">
                {t("area.tolerance")}
                <input
                  type="range"
                  min={TOLERANCE.min}
                  max={TOLERANCE.max}
                  value={tolerance}
                  onChange={(e) => changeTolerance(Number(e.target.value))}
                  className="block h-11 w-full accent-accent"
                />
                <span className="flex justify-between gap-3">
                  <span>{t("area.stricter")}</span>
                  <span className="text-right">{t("area.looser")}</span>
                </span>
              </label>
            </div>
          </details>
        </>
      )}
      {!isSaved && !isCounting && <Note>{t("mockup.uploadHint")}</Note>}
    </Sheet>
  );
}

type SpotRowProps = {
  number: number;
  spot: Spot;
  color: string;
  /** Ковёр, которому принадлежит место. Нет, если место не ковёр. */
  rug?: FoundRug;
  /** Размер одного этого места. */
  own: FoundRug;
  onChange: (patch: Partial<Spot>) => void;
  children: ReactNode;
};
/** Место на макете: номер как на картинке, название ковра и сколько он занимает. */
function SpotRow({ number, spot, color, rug, own, onChange, children }: SpotRowProps) {
  const measured = (x: FoundRug) => `${area(x.area_cm2)} · ${size(x)}`;
  return (
    <li className="flex items-start gap-3">
      <span
        aria-hidden
        className={`mt-7 grid size-9 shrink-0 place-items-center rounded-full font-bold ${rug ? "text-white" : "bg-raised text-muted"}`}
        style={rug && { backgroundColor: color }}
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        {rug ? (
          <Field
            label={t("area.name", { n: number })}
            maxLength={MAX_LENGTH.name}
            list="canvas-rugs"
            autoComplete="off"
            value={spot.name}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        ) : (
          <p className="mt-7 flex min-h-9 items-center text-muted">{t("area.isOff")}</p>
        )}
        <div className="flex flex-wrap gap-2 empty:hidden">{rug && children}</div>
        <Muted>{measured(own)}</Muted>
        {rug && rug.spots.length > 1 && <Muted>{t("area.whole", { n: rug.spots.length, size: measured(rug) })}</Muted>}
      </div>
      <div className="mt-7">
        <IconButton
          icon={rug ? CircleOff : Undo2}
          label={t(rug ? "area.off" : "area.on", { n: number })}
          onClick={() => onChange({ isOff: !spot.isOff })}
        />
      </div>
    </li>
  );
}
