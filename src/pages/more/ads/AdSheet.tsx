import { CircleDot, CircleOff, Coins, Hourglass, Layers2, Megaphone, Store, TextCursorInput } from "lucide-react";
import { useState } from "react";
import { AD_STATUSES, AD_TYPES, type AdStatus, isAdPaid } from "../../../../shared/ads";
import { isFinished, MAX_LENGTH, GROSZ_PER_ZLOTY } from "../../../../shared/domain";
import type { Ad } from "../../../../shared/types";
import { t } from "../../../i18n";
import { useApp } from "../../../lib/api";
import { decimalZl, grosz, optExact, today, WHOLE } from "../../../lib/format";
import { links } from "../../../lib/links";
import { rugStepName } from "../../../lib/stock";
import { Button, Choice, CommentField, Field, Muted, Options, Select, Sheet } from "../../../ui";
import { RugPicker } from "./RugPicker";

/** Откуда ковёр: из приложения, только вписанное название или реклама общая. */
type Source = "list" | "typed" | "none";

/** ad: запись, которую правят. rugId: ковёр, со страницы которого пришли. */
type AdSheetProps = { ad: Ad | null; rugId?: string; onClose: () => void };
export function AdSheet({ ad, rugId, onClose }: AdSheetProps) {
  const { s, act } = useApp();
  const [status, setStatus] = useState<AdStatus>(ad?.status ?? "active"),
    [source, setSource] = useState<Source>(() => {
      if (ad) return ad.rug_id ? "list" : ad.rug_name ? "typed" : "none";
      return rugId || s.rugs.some(isFinished) ? "list" : "none";
    }),
    [rug_id, setRug] = useState(ad ? ad.rug_id : (rugId ?? null)),
    [picking, setPicking] = useState(!rug_id);
  const rug = s.rugs.find((r) => r.id === rug_id),
    platforms = s.platforms.filter((p) => !p.removed || p.id === ad?.platform_id);
  const save = async (f: Record<string, string>) => {
    if (source === "list" && !rug_id) throw new Error(t("ad.pickRug"));
    const body = {
      rug_id: source === "list" ? rug_id : null,
      rug_name: source === "typed" ? f.name : undefined,
      platform_id: f.platform || null,
      type: f.type,
      status,
      date: f.date,
      days: optExact(f.days),
      cost: grosz(f.cost),
      comment: f.comment.trim(),
    };
    return ad ? act("ad.edit", { ...body, ad_id: ad.id }) : act("ad.add", body);
  };
  return (
    <Sheet icon={Megaphone} title={t(ad ? "ad.edit" : "ad.add")} onClose={onClose} onSubmit={save}>
      <Choice
        label={t("ad.rug")}
        value={source}
        onChange={setSource}
        items={[
          ["list", t("ad.fromList"), Layers2],
          ["typed", t("ad.typeRug"), TextCursorInput],
          ["none", t("ad.noRug"), CircleOff],
        ]}
      />
      {source === "list" && rug && (
        <div className="flex items-center justify-between gap-3 rounded-xl border-flow p-3">
          <div className="min-w-0">
            <div className="break-words font-semibold">{rug.name}</div>
            <Muted>{rugStepName(s, rug)}</Muted>
          </div>
          {!picking && <Button onClick={() => setPicking(true)}>{t("ad.changeRug")}</Button>}
        </div>
      )}
      {source === "list" && picking && (
        <div className="scroll-area max-h-80 overflow-y-auto rounded-xl border-flow p-3">
          <RugPicker
            value={rug_id}
            like={ad?.rug_name}
            onPick={(id) => {
              setRug(id);
              setPicking(false);
            }}
          />
        </div>
      )}
      {source === "typed" && (
        <Field label={t("ad.rugName")} name="name" maxLength={MAX_LENGTH.name} defaultValue={ad?.rug_name} />
      )}
      <div>
        <Select label={t("ad.platform")} name="platform" icon={Store} defaultValue={ad?.platform_id ?? ""}>
          <option value="">{t("ad.noPlatform")}</option>
          <Options items={platforms} />
        </Select>
        <div className="mt-1.5">
          <Muted>
            {t("ad.newPlatform")}{" "}
            <a href={links.platforms} className="text-accent underline underline-offset-4">
              {t("more.platforms")}
            </a>
          </Muted>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label={t("ad.type")} name="type" icon={Megaphone} defaultValue={ad?.type}>
          <Options items={AD_TYPES.map((id) => ({ id, name: t(`ad.type.${id}`) }))} />
        </Select>
        <Select
          label={t("ad.status")}
          icon={CircleDot}
          value={status}
          onChange={(e) => setStatus(e.target.value as AdStatus)}
        >
          <Options items={AD_STATUSES.map((id) => ({ id, name: t(`ad.status.${id}`) }))} />
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("f.date")}
          name="date"
          type="date"
          max={isAdPaid(status) ? today() : undefined}
          defaultValue={ad?.date ?? today()}
        />
        <Field
          label={t("ad.cost")}
          name="cost"
          icon={Coins}
          scale={GROSZ_PER_ZLOTY}
          defaultValue={ad ? decimalZl(ad.cost) : ""}
        />
      </div>
      <Field
        label={t("ad.daysField")}
        name="days"
        icon={Hourglass}
        scale={WHOLE}
        required={false}
        placeholder={t("sale.optional")}
        defaultValue={ad?.days ?? ""}
      />
      <CommentField defaultValue={ad?.comment} />
    </Sheet>
  );
}
