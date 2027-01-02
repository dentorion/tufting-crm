import { ArrowRight, Image as ImageIcon, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { State, StoredImage } from "../../../shared/types";
import { isOnFrame } from "../../../shared/domain";
import { t } from "../../i18n";
import { fileUrl, request, useApp } from "../../lib/api";
import { dateTime, day, fileSize } from "../../lib/format";
import { links, rugPlace } from "../../lib/links";
import { Button, Card, Confirm, ErrorText, Muted, Note, Sheet, useParts } from "../../ui";

/** Картинка, её подпись и место, где она стоит. */
type Shown = StoredImage & { name: string; place?: string };

function shownImage(s: State, image: StoredImage): Shown {
  const canvas = s.canvases.find((c) => c.id === image.canvas_id),
    rug = s.rugs.find((r) => r.id === image.rug_id);
  if (canvas)
    return {
      ...image,
      name: t("home.canvas", { n: canvas.number }),
      place: isOnFrame(canvas) ? links.frame(canvas.frame_id) : links.archive(canvas.id),
    };
  if (rug) {
    const origin = s.canvases.find((c) => c.id === rug.canvas_id);
    return { ...image, name: rug.name, place: rugPlace(rug, origin) };
  }
  return { ...image, name: day(image.saved_at) };
}

/** Список с сервера. Записали новое действие: читаем заново. */
function useImages() {
  const { s } = useApp();
  const [images, setImages] = useState<StoredImage[]>(),
    [error, setError] = useState("");
  const newest = s.events[0]?.seq;
  useEffect(() => {
    let isCurrent = true;
    setError("");
    request<StoredImage[]>("images")
      .then((list) => isCurrent && setImages(list))
      .catch((e: Error) => isCurrent && setError(e.message));
    return () => {
      isCurrent = false;
    };
  }, [newest]);
  return { images: images?.map((x) => shownImage(s, x)), error };
}

const sizeOf = (list: StoredImage[]) => fileSize(list.reduce((sum, x) => sum + x.bytes, 0));

/** Все макеты и фото ковров. Удалить отсюда можно только то, что нигде не используется. */
export function Images() {
  const { act } = useApp();
  const { images, error } = useImages();
  const [open, setOpen] = useState<Shown | null>(null),
    [removing, setRemoving] = useState<Shown[] | null>(null);
  if (!images) return <ErrorText>{error}</ErrorText>;
  if (!images.length)
    return (
      <Card>
        <Muted>{t("images.none")}</Muted>
      </Card>
    );
  const unused = images.filter((x) => !x.canvas_id && !x.rug_id),
    isSingle = removing?.length === 1;
  return (
    <>
      <ErrorText>{error}</ErrorText>
      <Muted>{t("images.total", { n: images.length, size: sizeOf(images) })}</Muted>
      <Card className="space-y-4">
        <Heading title={t("images.unused")} list={unused} />
        <Muted>{t(unused.length ? "images.unusedHint" : "images.noUnused")}</Muted>
        {unused.length > 0 && (
          <>
            <Gallery list={unused} onOpen={setOpen} />
            <Button icon={Trash2} className="text-danger" onClick={() => setRemoving(unused)}>
              {t("images.removeAll", { n: unused.length })}
            </Button>
          </>
        )}
      </Card>
      <Group title={t("images.mockups")} list={images.filter((x) => x.canvas_id)} onOpen={setOpen} />
      <Group title={t("images.photos")} list={images.filter((x) => x.rug_id)} onOpen={setOpen} />
      {open && <ImageSheet image={open} onClose={() => setOpen(null)} onRemove={() => setRemoving([open])} />}
      {removing && (
        <Confirm
          title={isSingle ? t("images.removeTitle") : t("images.removeAllTitle", { n: removing.length })}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await act("images.remove", { files: removing.map((x) => x.file) });
            setOpen(null);
          }}
        >
          <Note danger>{t("images.removeHint")}</Note>
        </Confirm>
      )}
    </>
  );
}

const Heading = ({ title, list }: { title: string; list: Shown[] }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
    <h2 className="font-semibold">{title}</h2>
    {list.length > 0 && (
      <Muted>
        {list.length} · {sizeOf(list)}
      </Muted>
    )}
  </div>
);

type ListProps = { list: Shown[]; onOpen: (image: Shown) => void };
function Group({ title, list, onOpen }: ListProps & { title: string }) {
  if (!list.length) return null;
  return (
    <Card className="space-y-4">
      <Heading title={title} list={list} />
      <Gallery list={list} onOpen={onOpen} />
    </Card>
  );
}

function Gallery({ list, onOpen }: ListProps) {
  const { shown, more } = useParts(list);
  return (
    <div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
        {shown.map((x) => (
          <li key={x.file}>
            <button
              type="button"
              aria-label={t("images.open", { name: x.name, at: dateTime(x.saved_at) })}
              onClick={() => onOpen(x)}
              className="block w-full text-left transition hover:brightness-110 active:scale-[.98]"
            >
              <img
                src={fileUrl(x.file)}
                alt=""
                loading="lazy"
                decoding="async"
                className="aspect-square w-full rounded-xl border border-line bg-raised object-cover"
              />
              <span className="mt-1.5 block truncate text-sm font-medium">{x.name}</span>
              <span className="block text-[13px] text-muted">{fileSize(x.bytes)}</span>
            </button>
          </li>
        ))}
      </ul>
      {more}
    </div>
  );
}

type ImageSheetProps = { image: Shown; onClose: () => void; onRemove: () => void };
function ImageSheet({ image, onClose, onRemove }: ImageSheetProps) {
  const isUsed = !!image.canvas_id || !!image.rug_id;
  return (
    <Sheet icon={ImageIcon} title={isUsed ? image.name : t("images.unusedOne")} onClose={onClose}>
      <img
        src={fileUrl(image.file)}
        alt={image.name}
        className="max-h-[50dvh] min-h-40 w-full rounded-xl bg-raised object-contain"
      />
      <Muted>
        {dateTime(image.saved_at)} · {fileSize(image.bytes)}
      </Muted>
      {isUsed ? (
        <Muted>{t("images.usedHint")}</Muted>
      ) : (
        <Button icon={Trash2} className="w-full text-danger" onClick={onRemove}>
          {t("images.remove")}
        </Button>
      )}
      {image.place && (
        <a href={image.place} className="flex min-h-11 items-center gap-2 font-semibold text-accent hover:underline">
          {t("images.place")}
          <ArrowRight aria-hidden className="size-4" />
        </a>
      )}
    </Sheet>
  );
}
