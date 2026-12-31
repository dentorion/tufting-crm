import { Image as ImageIcon, Link, Megaphone, Pencil, Trash2 } from "lucide-react";
import { AD_STATUSES, isAdPaid } from "../../../../shared/ads";
import type { Ad, Rug, State } from "../../../../shared/types";
import { t } from "../../../i18n";
import { fileUrl, useApp, useRun } from "../../../lib/api";
import { day, zl } from "../../../lib/format";
import { rugPlace } from "../../../lib/links";
import { ErrorText, IconButton, IconTile, Muted, Options } from "../../../ui";

/** Одна реклама. Статус меняется прямо в строке. */
type AdRowProps = { ad: Ad; onEdit: () => void; onPickRug: () => void; onRemove: () => void };
export function AdRow({ ad, onEdit, onPickRug, onRemove }: AdRowProps) {
  const { s } = useApp(),
    { error, run } = useRun();
  const rug = s.rugs.find((r) => r.id === ad.rug_id),
    place = rug && rugPlace(rug, canvasOf(s, rug)),
    platform = s.platforms.find((p) => p.id === ad.platform_id)?.name;
  const name = rug?.name ?? (ad.rug_name || t("ad.noRug")),
    label = `${name}, ${platform ?? t("ad.noPlatform")}, ${day(ad.date)}`;
  return (
    <article className="flex gap-3 border-b border-line py-4 last:border-0 last:pb-0">
      <RugPicture rug={rug} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="min-w-0 break-words font-semibold">
            {rug ? (
              <button
                type="button"
                aria-label={t("ad.changeRugOf", { name })}
                title={t("ad.changeRug")}
                onClick={onPickRug}
                // Нажимается 44 px, а строка остаётся прежней высоты.
                className="-my-2.5 min-h-11 text-left hover:text-accent"
              >
                {name}
                <Link aria-hidden className="ml-1.5 inline size-3.5 text-muted" />
              </button>
            ) : (
              name
            )}
          </h3>
          {/* Приглушённая сумма в «Потрачено» не входит. */}
          <span className={`whitespace-nowrap text-lg font-bold ${isAdPaid(ad.status) ? "text-accent" : "text-muted"}`}>
            {zl(ad.cost)}
          </span>
        </div>
        <Muted>
          <span className="break-words">
            {[platform, t(`ad.type.${ad.type}`), day(ad.date), ad.days && t("ad.days", { n: ad.days })]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </Muted>
        {ad.comment && <div className="break-words text-sm">{ad.comment}</div>}
        {!rug && (
          <button
            type="button"
            aria-label={`${t("ad.chooseRug")}: ${label}`}
            onClick={onPickRug}
            className="-mb-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-accent hover:underline"
          >
            <Link aria-hidden className="size-4" />
            {t("ad.chooseRug")}
          </button>
        )}
        <div className="mt-2 flex items-center justify-between gap-2">
          <select
            aria-label={`${t("ad.status")}: ${label}`}
            value={ad.status}
            onChange={(e) => run("ad.status", { ad_id: ad.id, status: e.target.value })}
            className="min-h-11 min-w-0 rounded-xl border border-field bg-input px-3 font-medium hover:border-muted"
          >
            <Options items={AD_STATUSES.map((id) => ({ id, name: t(`ad.status.${id}`) }))} />
          </select>
          <div className="-mr-2 flex shrink-0">
            {place && <IconButton icon={ImageIcon} label={t("ad.openRug", { name })} href={place} />}
            <IconButton icon={Pencil} label={t("set.edit", { name: label })} onClick={onEdit} />
            <IconButton danger icon={Trash2} label={t("set.remove", { name: label })} onClick={onRemove} />
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
      </div>
    </article>
  );
}

const canvasOf = (s: State, rug?: Rug) => s.canvases.find((c) => c.id === rug?.canvas_id);

/** Фото ковра, а без него макет полотна. Нет ни того, ни другого: значок рекламы. */
function RugPicture({ rug }: { rug?: Rug }) {
  const { s } = useApp();
  const picture = rug?.photo ?? canvasOf(s, rug)?.mockup;
  return picture ? (
    <img src={fileUrl(picture)} alt="" loading="lazy" className="size-12 shrink-0 rounded-xl object-cover" />
  ) : (
    <IconTile icon={Megaphone} tone="accent" />
  );
}
