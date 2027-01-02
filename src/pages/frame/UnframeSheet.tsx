import { CircleCheckBig, PaintBucket, Undo2, Unlink2 } from "lucide-react";
import type { Canvas, Frame, Rug } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp, useRun } from "../../lib/api";
import { grams } from "../../lib/format";
import { links } from "../../lib/links";
import { canCut, photosFromMockup } from "../../lib/rugPhotos";
import { lastUndoable, stepName, withYarnOut } from "../../lib/stock";
import { Button, Card, ErrorText, Note, Sheet } from "../../ui";
import { GlueCans, useGlue } from "./GlueCans";
import { NeverYarn, rugNames, YarnOutSheet } from "./YarnCheck";

type UnframeSheetProps = { frame: Frame; canvas: Canvas; rugs: Rug[]; onDone: () => void; onClose: () => void };
/** Подтверждение: полотно проклеено и снято, ковры ждут стрижку, рама свободна.
 *  Если вес клея ещё не записан, его вносят здесь же или явно отказываются. */
export function UnframeSheet({ frame, canvas, rugs, onDone, onClose }: UnframeSheetProps) {
  const { s, act, upload } = useApp();
  const glue = useGlue();
  const out = withYarnOut(s, rugs),
    weighed = canvas.glue_g > 0,
    look = { icon: Unlink2, title: t("frame.unframeTitle"), onClose };
  if (out.length) return <YarnOutSheet {...look} rugs={out} />;
  const save = async () => {
    // Фото до снятия: тогда отмена снятия остаётся последней записью. Без фото снять с рамы тоже можно.
    try {
      for (const { rug, photo } of await photosFromMockup(canvas, rugs)) await upload(`rugs/${rug.id}/photo`, photo);
    } catch {
      // Ковёр останется без фото, его добавят вручную.
    }
    await act("canvas.unframe", { canvas_id: canvas.id, ...(!weighed && glue.params()) });
    onDone();
  };
  return (
    <Sheet
      {...look}
      submit={t("frame.unframeSubmit")}
      submitIcon={Unlink2}
      onSubmit={weighed || glue.ready ? save : undefined}
    >
      <Note>
        <p className="break-words">
          {t("frame.unframeMove", { step: stepName(s, "wait_shear"), rugs: rugNames(rugs) })}
        </p>
        <p className="mt-1 break-words">{t("frame.unframeFree", { frame: frame.name })}</p>
        {rugs.some((r) => canCut(canvas, r)) && <p className="mt-1">{t("frame.unframePhotos")}</p>}
      </Note>
      <NeverYarn rugs={rugs} />
      {weighed ? (
        <Note icon={PaintBucket}>{t("frame.glueDone", { g: grams(canvas.glue_g) })}</Note>
      ) : (
        <GlueCans glue={glue} skipHint={t("frame.noWeightEver")} />
      )}
    </Sheet>
  );
}

/** Сразу после снятия с рамы: что произошло и отмена. Пропадает, как только в приложении сделали что-то ещё. */
export function Unframed({ canvas }: { canvas: Canvas }) {
  const { s } = useApp(),
    { error, run } = useRun();
  const last = lastUndoable(s);
  if (last?.type !== "canvas.unframe" || last.data.number !== canvas.number) return null;
  return (
    <div role="status">
      <Card className="flex flex-wrap items-center gap-3">
        <CircleCheckBig aria-hidden className="size-5 shrink-0 text-good" />
        <div className="min-w-48 flex-1 font-medium">
          {t("frame.unframed", { n: canvas.number })}
          <a
            href={links.archive(canvas.id)}
            className="block w-fit py-1 text-sm font-normal text-accent underline underline-offset-4"
          >
            {t("frame.toArchive")}
          </a>
        </div>
        <Button icon={Undo2} onClick={() => run("undo", { seq: last.seq })}>
          {t("frame.undo")}
        </Button>
        <ErrorText>{error}</ErrorText>
      </Card>
    </div>
  );
}
