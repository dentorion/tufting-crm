import {
  BadgeCheck,
  Check,
  CircleOff,
  Grid2x2,
  PackageCheck,
  PackageX,
  Percent,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import { useState } from "react";
import { MAX_LENGTH, UNIT } from "../../../shared/domain";
import type { Rug } from "../../../shared/types";
import { type Key, t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimalZl, grosz, num, optGrosz, today } from "../../lib/format";
import { kindIcon } from "../../lib/icons";
import { inStock } from "../../lib/stock";
import { Choice, Field, MaterialOptions, Note, Select, Sheet } from "../../ui";

type RugSheetProps = { rug: Rug; onClose: () => void };

const OptionalComment = () => (
  <Field
    label={t("sale.comment")}
    name="comment"
    required={false}
    maxLength={MAX_LENGTH.comment}
    placeholder={t("sale.optional")}
  />
);

/** Приклеена ли ткань. no: что значит ответ «нет» на этом шаге. */
function BackingQuestion({ value, no, onChange }: { value?: boolean; no: Key; onChange: (v: boolean) => void }) {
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
function BackingFields({ rug }: { rug: Rug }) {
  const { s } = useApp();
  const sticks = inStock(s, "stick");
  const [scrap, setScrap] = useState(false),
    [stick, setStick] = useState(sticks[0]?.id ?? "");
  return (
    <>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="scrap"
          className="size-5 accent-accent"
          checked={scrap}
          onChange={(e) => setScrap(e.target.checked)}
        />
        {t("rug.scrap")}
      </label>
      {!scrap && (
        <>
          <Select required label={t("rug.backing")} name="backing">
            <MaterialOptions materials={inStock(s, "backing")} />
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("f.width")} name="width" inputMode="numeric" defaultValue={rug.width_cm} />
            <Field label={t("f.length")} name="length" inputMode="numeric" defaultValue={rug.length_cm} />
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
const backingBody = (f: Record<string, string>) => ({
  scrap: f.scrap === "on",
  backing_id: f.backing,
  backing_w: num(f.width ?? ""),
  backing_l: num(f.length ?? ""),
  stick_id: f.stick || null,
  stick_qty: num(f.stick_qty ?? "", UNIT.stick),
});

/** Ковёр готов (с вопросом про ткань) или приклейка ткани позже. */
export function BackingSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  const finishing = rug.stage === "wait_shear" || rug.stage === "shearing";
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

/** Выставить на продажу. */
export function ListingSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Store}
      submitIcon={Store}
      title={`${t("rug.list")}: ${rug.name}`}
      submit={t("rug.list")}
      onClose={onClose}
      onSubmit={(f) => act("rug.list", { rug_id: rug.id, price: grosz(f.price) })}
    >
      <Field
        label={t("rug.listPrice")}
        name="price"
        inputMode="decimal"
        defaultValue={rug.list_price === null ? "" : decimalZl(rug.list_price)}
      />
    </Sheet>
  );
}

/** Ковёр куплен и отправлен. Если ткани на нём нет, спрашиваем о ней: после отправки её уже не приклеить. */
export function SellSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const [glued, setGlued] = useState<boolean>();
  const save = (f: Record<string, string>) =>
    act("rug.sell", {
      rug_id: rug.id,
      price: grosz(f.price),
      date: f.date,
      platform: f.platform || null,
      fee: optGrosz(f.fee),
      shipping: optGrosz(f.shipping),
      comment: f.comment.trim(),
      has_backing: glued,
      ...backingBody(f),
    });
  return (
    <Sheet
      icon={BadgeCheck}
      submitIcon={BadgeCheck}
      title={`${t("rug.sell")}: ${rug.name}`}
      submit={t("rug.sell")}
      onClose={onClose}
      onSubmit={save}
    >
      <Note>{t("sale.hint")}</Note>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("f.price")}
          name="price"
          inputMode="decimal"
          defaultValue={rug.listed ? decimalZl(rug.list_price!) : ""}
        />
        <Field label={t("f.date")} name="date" type="date" defaultValue={today()} />
      </div>
      <Select label={t("sale.platform")} name="platform" icon={Store}>
        <option value="">{t("f.none")}</option>
        {s.platforms
          .filter((p) => !p.removed)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("sale.fee")}
          name="fee"
          icon={Percent}
          inputMode="decimal"
          required={false}
          placeholder={t("sale.ifAny")}
        />
        <Field
          label={t("sale.shipping")}
          name="shipping"
          icon={Truck}
          inputMode="decimal"
          required={false}
          placeholder={t("sale.ifAny")}
        />
      </div>
      <OptionalComment />
      {!rug.has_backing && <BackingQuestion no="back.sent" value={glued} onChange={setGlued} />}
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
      <OptionalComment />
    </Sheet>
  );
}

export function ReturnSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      icon={PackageX}
      title={t("return.title", { name: rug.name })}
      submit={t("return.do")}
      onClose={onClose}
      onSubmit={(f) => act("rug.return", { rug_id: rug.id, date: f.date, comment: f.comment.trim() })}
    >
      <Field label={t("return.date")} name="date" type="date" min={rug.sold_on!} defaultValue={today()} />
      <OptionalComment />
      <Note>{t("return.hint")}</Note>
    </Sheet>
  );
}
