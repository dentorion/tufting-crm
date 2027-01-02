import { t } from "../i18n";
import { fileUrl } from "./api";
import { IMAGE_SIDE, pixelsOf, readImage } from "./image";
import { TOLERANCE } from "./shapes";
import type { ShapesAnswer, ShapesQuery } from "./shapesWorker";

/** Загружает картинку макета. */
export const mockupFile = (mockup: string): Promise<Blob> =>
  fetch(fileUrl(mockup)).then(
    (r) => (r.ok ? r.blob() : Promise.reject(new Error(t("err.network")))),
    () => Promise.reject(new Error(t("err.network"))),
  );

/** Находит ковры на сохранённом макете, один раз и без уточнений. Для окна, где фон уточняют, есть useShapes. */
export async function findOnMockup(file: Blob) {
  const image = pixelsOf(await readImage(file, IMAGE_SIDE.shapes)),
    worker = new Worker(new URL("./shapesWorker.ts", import.meta.url), { type: "module" });
  try {
    const found = await new Promise<ShapesAnswer>((ok, fail) => {
      worker.onmessage = ({ data }: MessageEvent<ShapesAnswer>) => ok(data);
      worker.onerror = () => fail(new Error(t("err.bad_image")));
      const { data, width, height } = image;
      const query: ShapesQuery = { image: { data, width, height }, background: "auto", tolerance: TOLERANCE.usual };
      worker.postMessage(query);
    });
    return { ...found, image };
  } finally {
    worker.terminate();
  }
}
