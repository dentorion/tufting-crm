import { Camera, Image as ImageIcon, ImageUp, type LucideIcon, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Rug } from "../../shared/types";
import { t } from "../i18n";
import { fileUrl, useApp } from "../lib/api";
import { IMAGE_SIDE, prepareImage } from "../lib/image";
import { Button, ErrorText, Muted } from "./basic";
import { Note } from "./form";
import { Confirm, Sheet } from "./Sheet";
import { useFileUrl } from "./useFileUrl";

const SMALL = { photo: "size-14 rounded-xl border border-line bg-raised", empty: "size-11 rounded-xl bg-raised" };
const LARGE = { photo: "size-22 rounded-2xl bg-raised", empty: "size-22 rounded-2xl bg-raised" };

/** Фото на карточке ковра. large: главная картинка карточки. Нажатие открывает его крупно, а если фото нет, предлагает добавить. */
export function RugPhoto({ rug, large }: { rug: Rug; large?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={t(rug.photo ? "photo.open" : "photo.add", { name: rug.name })}
        onClick={() => setOpen(true)}
        // z-1: карточка целиком служит ссылкой, а кнопка стоит в разметке раньше неё.
        className={`relative z-1 grid shrink-0 place-items-center overflow-hidden text-muted transition hover:brightness-110 hover:text-accent active:scale-[.98] ${(large ? LARGE : SMALL)[rug.photo ? "photo" : "empty"]}`}
      >
        {rug.photo ? (
          <img src={fileUrl(rug.photo)} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : (
          <Camera aria-hidden className={large ? "size-6" : "size-5"} />
        )}
      </button>
      {open && <PhotoSheet rug={rug} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Просмотр и выбор. Новое фото сначала показываем таким, каким оно сохранится, прежнее до сохранения на месте. */
function PhotoSheet({ rug, onClose }: { rug: Rug; onClose: () => void }) {
  const { act, upload } = useApp();
  const [picked, setPicked] = useState<Blob | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [removing, setRemoving] = useState(false);
  const preview = useFileUrl(picked),
    src = picked ? preview : rug.photo && fileUrl(rug.photo);
  const pick = (file: File) => {
    setBusy(true);
    setError("");
    prepareImage(file, IMAGE_SIDE.photo)
      .then(setPicked)
      .catch((x: Error) => setError(x.message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <Sheet
        icon={ImageIcon}
        title={t("photo.title", { name: rug.name })}
        submit={t(rug.photo ? "photo.replace" : "save")}
        disabled={busy}
        onClose={onClose}
        onSubmit={picked ? () => upload(`rugs/${rug.id}/photo`, picked) : undefined}
      >
        {src ? (
          <img
            src={src}
            alt={t("photo.title", { name: rug.name })}
            className="max-h-[50dvh] min-h-40 w-full rounded-xl bg-raised object-contain"
          />
        ) : (
          <Muted>{t("photo.empty")}</Muted>
        )}
        {busy && <Muted>{t("photo.busy")}</Muted>}
        <ErrorText>{error}</ErrorText>
        {picked && rug.photo && <Note danger>{t("photo.replaceHint")}</Note>}
        <div className="flex flex-wrap gap-3 *:flex-1 *:whitespace-nowrap">
          {/* Камера есть у телефона. Новые Android по обычной кнопке показывают только галерею. */}
          <PickButton camera icon={Camera} label={t("photo.take")} onPick={pick} />
          <PickButton
            icon={ImageUp}
            label={t(picked ? "photo.another" : rug.photo ? "photo.replace" : "photo.choose")}
            onPick={pick}
          />
        </div>
        {rug.photo && !picked && (
          <Button icon={Trash2} className="w-full text-danger" onClick={() => setRemoving(true)}>
            {t("photo.remove")}
          </Button>
        )}
      </Sheet>
      {removing && (
        <Confirm
          title={t("photo.removeTitle", { name: rug.name })}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await act("rug.photo_remove", { rug_id: rug.id });
            onClose();
          }}
        >
          <Note danger>{t("photo.removeHint")}</Note>
        </Confirm>
      )}
    </>
  );
}

type PickProps = { icon: LucideIcon; label: string; camera?: boolean; onPick: (file: File) => void };
function PickButton({ icon, label, camera, onPick }: PickProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        icon={icon}
        className={camera ? "hidden! pointer-coarse:inline-flex!" : ""}
        onClick={() => input.current?.click()}
      >
        {label}
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          // Иначе тот же файл нельзя выбрать второй раз.
          e.target.value = "";
        }}
      />
    </>
  );
}
