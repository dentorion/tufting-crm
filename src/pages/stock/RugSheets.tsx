import { Check, CircleOff, Grid2x2, PackageCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { isShearing, UNIT } from "../../../shared/domain";
import type { Rug } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { exact, num } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock } from "../../lib/stock";
import { Choice, CommentField, Field, MaterialOptions, Note, Select, Sheet, Checkbox } from "../../ui";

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

/** Ткань и палочки, которые ушли на ковёр. */
export function BackingFields({ rug }: { rug: Rug }) {
  const { s } = useApp();
  const sticks = inStock(s, "stick");
  const [scrap, setScrap] = useState(false),
    [stick, setStick] = useState(sticks[0]?.id ?? "");
  return (
    <>
      <Checkbox name="scrap" checked={scrap} onChange={(e) => setScrap(e.target.checked)}>
        {t("rug.scrap")}
      </Checkbox>
      {!scrap && (
        <>
          <Select required label={t("rug.backing")} name="backing">
            <MaterialOptions materials={inStock(s, "backing")} />
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("f.width")} name="width" inputMode="numeric" defaultValue={rug.width_cm ?? undefined} />
            <Field label={t("f.length")} name="length" inputMode="numeric" defaultValue={rug.length_cm ?? undefined} />
          </div>
        </>
      )}
      <Select
        label={t("rug.stick")}
        name="stick"
        icon={kindIcon.stick}
        value={stick}
        onChange={(e) => setStick(e.target.value)}
      >
        <MaterialOptions materials={sticks} />
        <option value="">{t("rug.notUsed")}</option>
      </Select>
      {stick && <Field label={t("rug.stickQty")} name="stick_qty" inputMode="numeric" />}
    </>
  );
}
/** Поля BackingFields для сервера. Скрытых полей в форме нет, поэтому у каждого есть запасное пустое значение. */
export const backingBody = (f: Record<string, string>) => ({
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
