import { Check, CircleOff, Grid2x2, PackageCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { BACKING_MARGIN_CM, isEntered, isShearing, UNIT } from "../../../shared/domain";
import type { Rug } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { exact, num, WHOLE } from "../../lib/format";
import { inStock } from "../../lib/stock";
import { Checkbox, Choice, CommentField, Field, KindIcon, MaterialOptions, Muted, Note, Select, Sheet } from "../../ui";

export type RugSheetProps = { rug: Rug; onClose: () => void };

/** Приклеена ли ткань. no: что значит ответ «нет» на этом шаге. */
export function BackingQuestion({ value, no, onChange }: { value?: boolean; no: Key; onChange: (v: boolean) => void }) {
  return (
    <div role="group" aria-label={t("back.question")}>
      <div className="mb-2 font-medium">{t("back.question")}</div>
      <Choice
        label={t("back.question")}
        value={value}
        onChange={onChange}
        items={[
          [true, t("back.now"), Check],
          [false, t(no), CircleOff],
        ]}
      />
    </div>
  );
}

const withMargin = (cm: number | null) => (cm === null ? undefined : cm + 2 * BACKING_MARGIN_CM);
/** Ткань и палочки, которые ушли на ковёр. Ткань режут с запасом. У ковра без полотна она могла быть ещё до приложения. */
export function BackingFields({ rug }: { rug: Rug }) {
  const { s } = useApp();
  const sticks = inStock(s, "stick");
  const [before, setBefore] = useState(false),
    [scrap, setScrap] = useState(false),
    [stick, setStick] = useState(sticks[0]?.id ?? "");
  const wasBefore = isEntered(rug) && (
    <Checkbox name="before" checked={before} onChange={(e) => setBefore(e.target.checked)}>
      {t("back.before")}
    </Checkbox>
  );
  if (before) return wasBefore;
  return (
    <>
      {wasBefore}
      <Checkbox name="scrap" checked={scrap} onChange={(e) => setScrap(e.target.checked)}>
        {t("rug.scrap")}
      </Checkbox>
      {!scrap && (
        <>
          <Select required label={t("rug.backing")} name="backing">
            <MaterialOptions materials={inStock(s, "backing")} />
          </Select>
          <Muted>{t("rug.backingMargin", { n: BACKING_MARGIN_CM })}</Muted>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("f.width")} name="width" scale={WHOLE} defaultValue={withMargin(rug.width_cm)} />
            <Field label={t("f.length")} name="length" scale={WHOLE} defaultValue={withMargin(rug.length_cm)} />
          </div>
        </>
      )}
      <Select
        label={t("rug.stick")}
        name="stick"
        icon={<KindIcon kind="stick" />}
        value={stick}
        onChange={(e) => setStick(e.target.value)}
      >
        <MaterialOptions materials={sticks} />
        <option value="">{t("rug.notUsed")}</option>
      </Select>
      {stick && <Field label={t("rug.stickQty")} name="stick_qty" scale={WHOLE} />}
    </>
  );
}
/** Поля BackingFields для сервера. Скрытых полей в форме нет, поэтому у каждого есть запасное пустое значение. */
export const backingBody = (f: Record<string, string>) => ({
  before: f.before === "on",
  scrap: f.scrap === "on",
  backing_id: f.backing,
  backing_w: num(f.width ?? ""),
  backing_l: num(f.length ?? ""),
  stick_id: f.stick || null,
  stick_qty: exact(f.stick_qty ?? "", UNIT.stick),
});

/** Ковёр готов (с вопросом про ткань) или приклейка ткани позже. */
export function BackingSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  const finishing = isShearing(rug);
  const [glued, setGlued] = useState<boolean | undefined>(finishing ? undefined : true);
  return (
    <Sheet
      icon={finishing ? PackageCheck : Grid2x2}
      title={`${t(finishing ? "rug.finish" : "back.glue")}: ${rug.name}`}
      onClose={onClose}
      onSubmit={(f) =>
        act(finishing ? "rug.finish" : "rug.back", { rug_id: rug.id, has_backing: glued, ...backingBody(f) })
      }
    >
      {finishing && <BackingQuestion no="back.later" value={glued} onChange={setGlued} />}
      {glued === false && <Note>{t("back.laterHint")}</Note>}
      {glued && <BackingFields rug={rug} />}
    </Sheet>
  );
}

/** Ковёр испорчен при стрижке. */
export function SpoilSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      danger
      icon={Trash2}
      submitIcon={Trash2}
      title={t("spoil.title", { name: rug.name })}
      submit={t("spoil.do")}
      onClose={onClose}
      onSubmit={(f) => act("rug.spoil", { rug_id: rug.id, comment: f.comment.trim() })}
    >
      <Note danger>{t("spoil.hint")}</Note>
      <CommentField />
    </Sheet>
  );
}
