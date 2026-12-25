import { FlipVertical2, Image as ImageIcon, ImageUp, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Canvas } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { prepareImage } from "../../lib/image";
import { Button, Confirm, Note, Sheet } from "../../ui";

// В этом наборе «лево ↔ право» рисует именно FlipVertical2, а FlipHorizontal2 показывает «верх ↔ низ».
const MirrorIcon = FlipVertical2;

/** Макет полотна: миниатюра, просмотр, загрузка. Сохранённая картинка всегда такая, как на полотне. */
export function Mockup({ canvas }: { canvas: Canvas }) {
  const input = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState(false),
    [file, setFile] = useState<File | null>(null);
  const src = canvas.mockup && fileUrl(canvas.mockup);
  const choose = () => input.current?.click();
  return (
    <div className="shrink-0">
      <button
        type="button"
        aria-label={src ? t("mockup.open", { n: canvas.number }) : t("mockup.upload")}
        onClick={src ? () => setViewing(true) : choose}
        className={`flex size-20 items-center justify-center overflow-hidden rounded-xl border bg-raised transition hover:border-muted lg:w-full ${src ? "border-line lg:h-64" : "border-dashed border-muted lg:h-40"}`}
      >
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover lg:object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-accent">
            <ImageUp aria-hidden className="size-6" />
            <span className="text-xs font-semibold lg:text-base">
              <span className="lg:hidden">{t("mockup.title")}</span>
              <span className="hidden lg:inline">{t("mockup.upload")}</span>
            </span>
          </span>
        )}
      </button>
      {src && (
        <Button icon={ImageUp} className="mt-3 hidden! w-full lg:inline-flex!" onClick={choose}>
          {t("mockup.replace")}
        </Button>
      )}
      <input
        ref={input}
        hidden
        type="file"
        accept="image/jpeg,image/png"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setViewing(false);
          // Иначе тот же файл нельзя выбрать второй раз.
          e.target.value = "";
        }}
      />
      {file && <UploadSheet canvas={canvas} file={file} onClose={() => setFile(null)} />}
      {viewing && src && <ViewSheet canvas={canvas} src={src} onReplace={choose} onClose={() => setViewing(false)} />}
    </div>
  );
}

const Picture = ({ src, mirrored }: { src: string; mirrored: boolean }) => (
  <img
    src={src}
    alt={t("mockup.title")}
    className={`max-h-[50dvh] w-full rounded-xl bg-raised object-contain ${mirrored ? "-scale-x-100" : ""}`}
  />
);

/** Перед сохранением решают, отразить ли картинку. Предпросмотр показывает то, что запишется. */
function UploadSheet({ canvas, file, onClose }: { canvas: Canvas; file: File; onClose: () => void }) {
  const { upload } = useApp();
  const [src, setSrc] = useState(""),
    [mirrored, setMirrored] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Sheet
      icon={ImageUp}
      title={`${t("mockup.title")}: ${t("home.canvas", { n: canvas.number })}`}
      onClose={onClose}
      onSubmit={async () => upload(`canvases/${canvas.id}/mockup`, await prepareImage(file, mirrored))}
    >
      {src && <Picture src={src} mirrored={mirrored} />}
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl bg-raised px-3.5 font-medium">
        <input
          type="checkbox"
          className="size-5 accent-accent"
          checked={mirrored}
          onChange={(e) => setMirrored(e.target.checked)}
        />
        <span className="flex-1">{t("mockup.mirror")}</span>
        <MirrorIcon aria-hidden className="size-[18px] text-muted" />
      </label>
      <Note>{t("mockup.uploadHint")}</Note>
    </Sheet>
  );
}

type ViewProps = { canvas: Canvas; src: string; onReplace: () => void; onClose: () => void };
/** Просмотр. Набивают с изнанки, поэтому можно посмотреть и на лицевую сторону. Сам файл не меняется. */
function ViewSheet({ canvas, src, onReplace, onClose }: ViewProps) {
  const { act } = useApp();
  const [front, setFront] = useState(false),
    [removing, setRemoving] = useState(false);
  return (
    <>
      <Sheet
        icon={ImageIcon}
        title={`${t("mockup.title")}: ${t("home.canvas", { n: canvas.number })}`}
        onClose={onClose}
      >
        <Picture src={src} mirrored={front} />
        <p aria-live="polite" className="text-center text-sm text-muted">
          {t(front ? "mockup.asFront" : "mockup.asCanvas")}
        </p>
        <Button
          icon={MirrorIcon}
          aria-pressed={front}
          className="w-full aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:text-accent"
          onClick={() => setFront(!front)}
        >
          {t("mockup.flip")}
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <Button icon={ImageUp} onClick={onReplace}>
            {t("mockup.replace")}
          </Button>
          <Button icon={Trash2} className="text-danger" onClick={() => setRemoving(true)}>
            {t("mockup.remove")}
          </Button>
        </div>
      </Sheet>
      {removing && (
        <Confirm
          title={t("mockup.removeTitle", { n: canvas.number })}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await act("canvas.mockup_remove", { canvas_id: canvas.id });
            onClose();
          }}
        >
          <Note>{t("mockup.removeHint")}</Note>
        </Confirm>
      )}
    </>
  );
}
