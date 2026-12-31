import { Image as ImageIcon, ImageUp, Ruler, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Canvas } from "../../../shared/types";
import { t } from "../../i18n";
import { fileUrl, useApp } from "../../lib/api";
import { Button, Confirm, ErrorText, Note, Sheet } from "../../ui";
import { MirrorIcon } from "./MirrorIcon";
import { MockupSheet } from "./MockupSheet";

/** Макет полотна: миниатюра, просмотр, загрузка. Сохранённая картинка всегда такая, как на полотне. */
export function Mockup({ canvas }: { canvas: Canvas }) {
  const input = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState(false),
    [file, setFile] = useState<File | null>(null),
    [counted, setCounted] = useState<Blob | null>(null);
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
      {file && <MockupSheet canvas={canvas} file={file} onClose={() => setFile(null)} />}
      {counted && <MockupSheet isSaved canvas={canvas} file={counted} onClose={() => setCounted(null)} />}
      {viewing && src && (
        <ViewSheet
          canvas={canvas}
          src={src}
          onReplace={choose}
          onCount={(saved) => {
            setViewing(false);
            setCounted(saved);
          }}
          onClose={() => setViewing(false)}
        />
      )}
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

type ViewProps = {
  canvas: Canvas;
  src: string;
  onReplace: () => void;
  onCount: (saved: Blob) => void;
  onClose: () => void;
};
/** Просмотр. Набивают с изнанки, поэтому можно посмотреть и на лицевую сторону. Сам файл не меняется. */
function ViewSheet({ canvas, src, onReplace, onCount, onClose }: ViewProps) {
  const { act } = useApp();
  const [front, setFront] = useState(false),
    [removing, setRemoving] = useState(false),
    [error, setError] = useState("");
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
          className="w-full aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:text-accent"
          onClick={() => setFront(!front)}
        >
          {t("mockup.flip")}
        </Button>
        <Button
          icon={Ruler}
          className="w-full"
          onClick={() => {
            setError("");
            fetch(src)
              .then((r) => (r.ok ? r.blob() : Promise.reject()))
              .then(onCount, () => setError(t("err.network")));
          }}
        >
          {t("area.recount")}
        </Button>
        <ErrorText>{error}</ErrorText>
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
