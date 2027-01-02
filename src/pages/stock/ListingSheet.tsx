import { Pencil, Store } from "lucide-react";
import { useState } from "react";
import { MAX_LENGTH, GROSZ_PER_ZLOTY } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimalZl, optGrosz } from "../../lib/format";
import { isOnePrice, listingsOf } from "../../lib/stock";
import { Field, Sheet, Toggles, Checkbox } from "../../ui";
import type { RugSheetProps } from "./RugSheets";

const priceText = (price?: number | null) => (price == null ? "" : decimalZl(price));

/** Выставить на продажу, а у выставленного ковра изменить цены и площадки.
 *  Снятый с продажи и возвращённый ковёр помнит прошлые цены и площадки. */
export function ListingSheet({ rug, onClose }: RugSheetProps) {
  const { s, act } = useApp();
  // Прошлые цены берём один раз: пока окно открыто, данные мог обновить другой человек.
  const [start] = useState(() => {
    const all = listingsOf(s, rug),
      // Убранная из списка площадка остаётся только у ковра, который на ней сейчас стоит.
      named = all.flatMap(({ platform, price }) =>
        platform && (rug.listed || !platform.removed) ? { id: platform.id, price } : [],
      ),
      nowhere = all.find((x) => !x.platform);
    const isOne = named.length > 1 && isOnePrice(named);
    return { named, isOne, common: priceText((isOne ? named[0] : nowhere)?.price) };
  });
  const [chosen, setChosen] = useState(start.named.map((x) => x.id)),
    [prices, setPrices] = useState<Partial<Record<string, string>>>(() =>
      Object.fromEntries(start.named.map((x) => [x.id, priceText(x.price)])),
    );
  const [onePrice, setOnePrice] = useState(start.isOne),
    [common, setCommon] = useState(start.common);

  const platforms = s.platforms.filter((p) => !p.removed || start.named.some((x) => x.id === p.id)),
    picked = platforms.filter((p) => chosen.includes(p.id));
  /** Общая цена и цена без площадки подставляются, пока их не заменили. */
  const priceOn = (id: string) => (onePrice ? common : (prices[id] ?? common));
  const setPriceOn = (id: string, text: string) => (onePrice ? setCommon(text) : setPrices({ ...prices, [id]: text }));
  const toggleOnePrice = (on: boolean) => {
    if (on) setCommon(picked.map((p) => priceOn(p.id)).find((x) => x.trim()) ?? "");
    else setPrices({ ...prices, ...Object.fromEntries(picked.map((p) => [p.id, common])) });
    setOnePrice(on);
  };

  const save = async (f: Record<string, string>) => {
    const where = f.new_platform?.trim()
      ? { new_platform: f.new_platform, price: optGrosz(common) }
      : {
          places: picked.length
            ? picked.map((p) => ({ platform_id: p.id, price: optGrosz(priceOn(p.id)) }))
            : [{ platform_id: null, price: optGrosz(common) }],
        };
    await act(rug.listed ? "rug.relist" : "rug.list", { rug_id: rug.id, ...where });
  };
  const commonField = (
    <Field
      label={t("rug.listPrice")}
      name="price"
      scale={GROSZ_PER_ZLOTY}
      required={false}
      placeholder={t("sale.optional")}
      value={common}
      onChange={(e) => setCommon(e.target.value)}
    />
  );
  return (
    <Sheet
      icon={rug.listed ? Pencil : Store}
      submitIcon={rug.listed ? undefined : Store}
      title={`${t(rug.listed ? "rug.relist" : "rug.list")}: ${rug.name}`}
      submit={rug.listed ? undefined : t("rug.list")}
      onClose={onClose}
      onSubmit={save}
    >
      {platforms.length ? (
        <>
          <Toggles
            label={t("rug.platforms")}
            hint={t("rug.platformsHint")}
            items={platforms.map((p) => [p.id, p.name])}
            value={chosen}
            onChange={setChosen}
          />
          {picked.length > 1 && (
            <Checkbox checked={onePrice} onChange={(e) => toggleOnePrice(e.target.checked)}>
              {t("rug.onePrice")}
            </Checkbox>
          )}
          {!picked.length || (onePrice && picked.length > 1)
            ? commonField
            : picked.map((p) => (
                <Field
                  key={p.id}
                  label={t("rug.priceOn", { name: p.name })}
                  name="price"
                  scale={GROSZ_PER_ZLOTY}
                  required={false}
                  placeholder={t("sale.optional")}
                  value={priceOn(p.id)}
                  onChange={(e) => setPriceOn(p.id, e.target.value)}
                />
              ))}
        </>
      ) : (
        <>
          <Field
            label={t("rug.newPlatform")}
            name="new_platform"
            icon={Store}
            required={false}
            placeholder={t("sale.optional")}
            maxLength={MAX_LENGTH.listName}
          />
          {commonField}
        </>
      )}
    </Sheet>
  );
}
