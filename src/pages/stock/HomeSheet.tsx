import { House, Undo2 } from "lucide-react";
import { useState } from "react";
import { isEntered } from "../../../shared/domain";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { today } from "../../lib/format";
import { CommentField, Field, Note, Sheet } from "../../ui";
import { BackingFields, backingBody, BackingQuestion, type RugSheetProps } from "./RugSheets";

/** Готовый ковёр оставляют себе. */
export function HomeSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  const [glued, setGlued] = useState<boolean>();
  return (
    <Sheet
      icon={House}
      submitIcon={House}
      title={t("home.title", { name: rug.name })}
      submit={t("off.do")}
      onClose={onClose}
      onSubmit={(f) =>
        act("rug.home", {
          ...{ rug_id: rug.id, date: f.date, comment: f.comment.trim() },
          ...{ has_backing: glued, ...backingBody(f) },
        })
      }
    >
      <Note>{t("home.hint")}</Note>
      <Field label={t("home.date")} name="date" type="date" max={today()} defaultValue={today()} />
      <CommentField />
      {!isEntered(rug) && !rug.has_backing && <BackingQuestion no="back.home" value={glued} onChange={setGlued} />}
      {glued && <BackingFields rug={rug} />}
    </Sheet>
  );
}

export function HomeReturnSheet({ rug, onClose }: RugSheetProps) {
  const { act } = useApp();
  return (
    <Sheet
      icon={Undo2}
      submitIcon={Undo2}
      title={t("home.returnTitle", { name: rug.name })}
      submit={t("home.return")}
      onClose={onClose}
      onSubmit={() => act("home.return", { rug_id: rug.id })}
    >
      <Note>{t("home.returnHint")}</Note>
    </Sheet>
  );
}
