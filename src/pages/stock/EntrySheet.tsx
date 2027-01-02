import { BadgeCheck, Gift, Plus, Store } from "lucide-react";
import { useState } from "react";
import { ENTRY_STEPS, type EntryStep, GROSZ_PER_ZLOTY } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { optGrosz } from "../../lib/format";
import { Choice, Field, Note, Options, Select, Sheet } from "../../ui";
import { readRug, RugFields } from "../frame/RugForms";
import { GiftFields, giftBody } from "./GiftSheet";
import { saleBody, SaleFields } from "./SaleSheets";

const stepIcon = { listed: Store, sold: BadgeCheck, gifted: Gift };

/** Ковёр, который сделали до приложения. first: какой список открыт, такой ковёр и вносим. */
export function EntrySheet({ first, onClose }: { first: EntryStep; onClose: () => void }) {
  const { s, act } = useApp();
  const [step, setStep] = useState(first);
  const platforms = s.platforms.filter((p) => !p.removed);
  const details = (f: Record<string, string>) => {
    if (step === "sold") return saleBody(f);
    if (step === "gifted") return giftBody(f);
    return { places: [{ platform_id: f.platform || null, price: optGrosz(f.price) }] };
  };
  return (
    <Sheet
      icon={Plus}
      submitIcon={Plus}
      title={t("rug.enter")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) => act("rug.enter", { step, ...readRug(f), ...details(f) })}
    >
      <RugFields sizeOptional />
      <Choice
        label={t("ad.status")}
        value={step}
        onChange={setStep}
        items={ENTRY_STEPS.map((x) => [x, t(`enter.${x}`), stepIcon[x]])}
      />
      {step === "listed" && (
        <div className="grid gap-3 @half:grid-cols-2">
          <Select label={t("ad.platform")} name="platform" icon={Store}>
            <option value="">{t("f.none")}</option>
            <Options items={platforms} />
          </Select>
          <Field
            label={t("f.price")}
            name="price"
            scale={GROSZ_PER_ZLOTY}
            required={false}
            placeholder={t("sale.optional")}
          />
        </div>
      )}
      {step === "sold" && <SaleFields platform="" here={[]} others={platforms} />}
      {step === "gifted" && <GiftFields />}
      <Note>{t("enter.hint")}</Note>
    </Sheet>
  );
}
