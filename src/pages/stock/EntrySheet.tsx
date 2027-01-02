import { Plus, Store } from "lucide-react";
import { useState } from "react";
import { ENTRY_STEPS, type EntryStep, GROSZ_PER_ZLOTY, isEnteredInStock } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { optGrosz } from "../../lib/format";
import { stageIcon } from "../../lib/icons";
import { Checkbox, Choice, Field, Note, Options, Select, Sheet } from "../../ui";
import { readRug, RugFields } from "../frame/RugForms";
import { GiftFields, giftBody } from "./GiftSheet";
import { BackingQuestion } from "./RugSheets";
import { saleBody, SaleFields } from "./SaleSheets";

/** Ковёр, который сделали до приложения. first: какой список открыт, такой ковёр и вносим. */
export function EntrySheet({ first, onClose }: { first: EntryStep; onClose: () => void }) {
  const { s, act } = useApp();
  const [step, setStep] = useState(first),
    [hasBacking, setHasBacking] = useState<boolean>();
  const platforms = s.platforms.filter((p) => !p.removed);
  const details = (f: Record<string, string>) => {
    if (step === "sold") return saleBody(f);
    if (step === "gifted") return giftBody(f);
    if (step !== "listed") return {};
    return { places: [{ platform_id: f.platform || null, price: optGrosz(f.price) }] };
  };
  return (
    <Sheet
      icon={Plus}
      submitIcon={Plus}
      title={t("rug.enter")}
      submit={t("add")}
      onClose={onClose}
      onSubmit={(f) =>
        act("rug.enter", {
          step,
          ...readRug(f),
          ...details(f),
          has_backing: step === "wait_shear" ? f.backed === "on" : hasBacking,
        })
      }
    >
      {/* Ковёр под рукой, его можно измерить. Размер давно выставленного и ушедшего могут не помнить. */}
      <RugFields sizeOptional={step !== "wait_shear" && step !== "ready"} />
      <Choice
        label={t("ad.status")}
        value={step}
        onChange={setStep}
        items={ENTRY_STEPS.map((x) => [x, t(`enter.${x}`), stageIcon[x]])}
      />
      {step === "wait_shear" && <Checkbox name="backed">{t("back.already")}</Checkbox>}
      {isEnteredInStock(step) && <BackingQuestion no="back.later" value={hasBacking} onChange={setHasBacking} />}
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
