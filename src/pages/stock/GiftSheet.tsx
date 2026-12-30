import { Gift, Pencil } from "lucide-react";
import { useState } from "react";
import type { Rug } from "../../../shared/types";
import { isEntered } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today } from "../../lib/format";
import { CommentField, Field, Sheet } from "../../ui";
import { BackingFields, backingBody, BackingQuestion, type RugSheetProps } from "./RugSheets";

/** Когда подарили и кому. Старый подарок могут и не помнить, поэтому дата необязательна. */
export const GiftFields = ({ rug, date }: { rug?: Rug; date?: string }) => (
  <>
    <Field
      label={t("gift.date")}
      name="date"
      type="date"
      required={false}
      max={today()}
      defaultValue={rug?.gifted_on ?? date}
    />
    <CommentField defaultValue={rug?.gift_comment} />
  </>
);
export const giftBody = (f: Record<string, string>) => ({ date: f.date, comment: f.comment.trim() });

export function GiftSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  const [glued, setGlued] = useState<boolean>();
  return (
    <Sheet
      icon={Gift}
      submitIcon={Gift}
      title={`${t("gift.do")}: ${rug.name}`}
      submit={t("gift.do")}
      onClose={onClose}
      onSubmit={(f) => act("rug.gift", { rug_id: rug.id, ...giftBody(f), has_backing: glued, ...backingBody(f) })}
    >
      <GiftFields date={today()} />
      {!isEntered(rug) && !rug.has_backing && <BackingQuestion no="back.gifted" value={glued} onChange={setGlued} />}
      {glued && <BackingFields rug={rug} />}
    </Sheet>
  );
}

export function EditGiftSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Pencil}
      title={`${t("gift.edit")}: ${rug.name}`}
      onClose={onClose}
      onSubmit={(f) => act("gift.edit", { rug_id: rug.id, ...giftBody(f) })}
    >
      <GiftFields rug={rug} />
    </Sheet>
  );
}
