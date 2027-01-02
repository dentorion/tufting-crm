import { t } from "../i18n";

/** Большая сторона в пикселях. Макет рассматривают вблизи, фото ковра смотрят целиком. shapes: на чём ищем ковры. */
export const IMAGE_SIDE = { mockup: 2000, photo: 1600, shapes: 1400 };
const JPEG_QUALITY = 0.85;

const badImage = () => new Error(t("err.bad_image"));

/** Рисует картинку не больше maxSide по большей стороне, если нужно, отражённой. Прозрачный фон становится белым. */
export async function readImage(file: Blob, maxSide: number, mirrored = false): Promise<HTMLCanvasElement> {
  // from-image: снимки с телефона поворачиваем так, как их видно на экране.
  const img = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw badImage();
  });
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * k));
  canvas.height = Math.max(1, Math.round(img.height * k));
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  if (mirrored) {
    g.translate(canvas.width, 0);
    g.scale(-1, 1);
  }
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas;
}

export const pixelsOf = (canvas: HTMLCanvasElement) =>
  canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);

/** Готовит картинку к сохранению: уменьшает и сжимает в JPEG. Сведения о месте и времени съёмки пропадают. */
export async function prepareImage(file: Blob, maxSide: number, mirrored = false): Promise<Blob> {
  return toJpeg(await readImage(file, maxSide, mirrored));
}
const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(badImage())), "image/jpeg", JPEG_QUALITY));

/** Точки картинкой JPEG. */
export function jpegOf({ data, width, height }: Pick<ImageData, "data" | "width" | "height">): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.putImageData(new ImageData(data, width, height), 0, 0);
  return toJpeg(canvas);
}
