import { t } from "../i18n";

/** Большая сторона в пикселях. Макет рассматривают вблизи, фото ковра смотрят целиком. */
export const IMAGE_SIDE = { mockup: 2000, photo: 1600 };
const JPEG_QUALITY = 0.85;

/** Готовит картинку к сохранению: уменьшает до maxSide по большей стороне, если нужно, отражает по горизонтали и
 *  сжимает в JPEG. Прозрачный фон становится белым, а сведения о месте и времени съёмки пропадают. */
export async function prepareImage(file: File, maxSide: number, mirrored = false): Promise<Blob> {
  const badImage = () => new Error(t("err.bad_image"));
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
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(badImage())), "image/jpeg", JPEG_QUALITY));
}
