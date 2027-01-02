import { BadgeCheck, PackageX, Pencil, Percent, Store, Truck } from "lucide-react";
import { useState } from "react";
import { isEntered, GROSZ_PER_ZLOTY } from "../../../shared/domain";
import type { Platform, Sale } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimalZl, grosz, optGrosz, today } from "../../lib/format";
import { activeSale, isOnePrice, listingsOf } from "../../lib/stock";
import { CommentField, Field, Note, Options, Select, Sheet } from "../../ui";
import { BackingFields, backingBody, BackingQuestion, type RugSheetProps } from "./RugSheets";

type SaleFieldsProps = {
  /** Продажа, которую правят. */
  sale?: Sale;
  /** Цена, которая стоит в поле сначала. */
  price?: number;
  platform: string;
  /** Площадки, на которых ковёр стоит, и остальные. */
  here: Platform[];
  others: Platform[];
  /** Цена ковра на площадке. Подставляется, пока человек не ввёл свою. */
  priceOn?: (platformId: string) => number | undefined;
};
/** Сколько, когда и где: одинаково для продажи и для её правки. */
export function SaleFields({ sale, price, platform: first, here, others, priceOn }: SaleFieldsProps) {
  const [platform, setPlatform] = useState(first),
    [text, setText] = useState(price === undefined ? "" : decimalZl(price)),
    [typed, setTyped] = useState(false);
  const mustPick = here.length > 1;
  const pick = (id: string) => {
    setPlatform(id);
    const listed = priceOn?.(id);
    if (!typed && listed !== undefined) setText(decimalZl(listed));
  };
  return (
    <>
      <Select
        label={t("sale.platform")}
        name="platform"
        icon={Store}
        required={mustPick}
        value={platform}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">{t(mustPick ? "sale.pickPlatform" : "f.none")}</option>
        {here.length ? (
          <>
            <optgroup label={t("sale.listedHere")}>
              <Options items={here} />
            </optgroup>
            {others.length > 0 && (
              <optgroup label={t("sale.otherPlatforms")}>
                <Options items={others} />
              </optgroup>
            )}
          </>
        ) : (
          <Options items={others} />
        )}
      </Select>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("f.price")}
          name="price"
          scale={GROSZ_PER_ZLOTY}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setTyped(true);
          }}
        />
        <Field label={t("f.date")} name="date" type="date" max={today()} defaultValue={sale?.sold_on ?? today()} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <OptionalMoney label={t("sale.fee")} name="fee" icon={Percent} value={sale?.fee} />
        <OptionalMoney label={t("sale.shipping")} name="shipping" icon={Truck} value={sale?.shipping} />
      </div>
      <CommentField defaultValue={sale?.comment} />
    </>
  );
}
type MoneyProps = { label: string; name: string; icon: typeof Percent; value?: number | null };
const OptionalMoney = ({ value, ...field }: MoneyProps) => (
  <Field
    {...field}
    scale={GROSZ_PER_ZLOTY}
    required={false}
    placeholder={t("sale.ifAny")}
    defaultValue={value === null || value === undefined ? "" : decimalZl(value)}
  />
);
export const saleBody = (f: Record<string, string>) => ({
  price: grosz(f.price),
  date: f.date,
  platform: f.platform || null,
  fee: optGrosz(f.fee),
  shipping: optGrosz(f.shipping),
  comment: f.comment.trim(),
});

/** Ковёр куплен и отправлен. Если ткани на нём нет, спрашиваем о ней: после отправки её уже не приклеить. */
export function SellSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const [glued, setGlued] = useState<boolean>();
  const listings = rug.listed ? listingsOf(s, rug) : [],
    here = listings.flatMap(({ platform }) => (platform && !platform.removed ? platform : [])),
    others = s.platforms.filter((p) => !p.removed && !here.includes(p));
  // Из нескольких площадок человек выбирает сам, единственная уже выбрана.
  const platform = here.length === 1 ? here[0].id : "",
    priceOn = (id: string) => listings.find((x) => x.platform?.id === id)?.price ?? undefined;
  return (
    <Sheet
      icon={BadgeCheck}
      submitIcon={BadgeCheck}
      title={`${t("rug.sell")}: ${rug.name}`}
      submit={t("rug.sell")}
      onClose={onClose}
      onSubmit={(f) => act("rug.sell", { rug_id: rug.id, ...saleBody(f), has_backing: glued, ...backingBody(f) })}
    >
      <Note>{t("sale.hint")}</Note>
      <SaleFields
        platform={platform}
        price={priceOn(platform) ?? (isOnePrice(listings) ? (listings[0]?.price ?? undefined) : undefined)}
        here={here}
        others={others}
        priceOn={priceOn}
      />
      {!isEntered(rug) && !rug.has_backing && <BackingQuestion no="back.sent" value={glued} onChange={setGlued} />}
      {glued && <BackingFields rug={rug} />}
    </Sheet>
  );
}

/** Ошиблись при продаже: поправить цену, площадку, расходы, дату или комментарий. */
export function EditSaleSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  const [sale] = useState(() => activeSale(s, rug));
  const title = `${t("sale.edit")}: ${rug.name}`;
  if (!sale) return <Sheet icon={Pencil} title={title} onClose={onClose} />;
  return (
    <Sheet
      icon={Pencil}
      title={title}
      onClose={onClose}
      onSubmit={(f) => act("sale.edit", { sale_id: sale.id, ...saleBody(f) })}
    >
      <SaleFields
        sale={sale}
        price={sale.price}
        platform={sale.platform ?? ""}
        here={[]}
        others={s.platforms.filter((p) => !p.removed || p.id === sale.platform)}
      />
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
      <Field label={t("return.date")} name="date" type="date" min={rug.sold_on!} max={today()} defaultValue={today()} />
      <CommentField />
      <Note>{t("return.hint")}</Note>
    </Sheet>
  );
}
