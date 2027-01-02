// Картинки в хранилище: макеты полотен и фото ковров.
import type { D1Database, R2Bucket, R2Object } from "@cloudflare/workers-types";
import type { StoredImage } from "../shared/types";
import { must } from "./errors";

/** Тип картинки по первым байтам: имени файла и заголовкам не верим. */
function imageType(body: ArrayBuffer): "jpg" | "png" | null {
  const head = new Uint8Array(body.slice(0, 4)),
    startsWith = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (startsWith(0xff, 0xd8, 0xff)) return "jpg";
  return startsWith(0x89, 0x50, 0x4e, 0x47) ? "png" : null;
}

/** Сохраняет картинку под новым именем и отдаёт его. */
export async function storeImage(files: R2Bucket, body: ArrayBuffer): Promise<string> {
  const ext = imageType(body);
  must(ext, "bad_image");
  const key = `${crypto.randomUUID()}.${ext}`;
  await files.put(key, body);
  return key;
}

type ImageUse = Pick<StoredImage, "file" | "canvas_id" | "rug_id">;
/** Картинки, на которые ссылаются полотна и ковры. */
export async function usedImages(db: D1Database): Promise<Map<string, ImageUse>> {
  const { results } = await db
    .prepare(
      `SELECT mockup AS file, id AS canvas_id, NULL AS rug_id FROM canvases WHERE mockup IS NOT NULL
       UNION ALL SELECT file, NULL, rug_id FROM rug_photos`,
    )
    .all<ImageUse>();
  return new Map(results.map((x) => [x.file, x]));
}

/** Все картинки хранилища, новые сверху. */
export async function readImages(db: D1Database, files: R2Bucket): Promise<StoredImage[]> {
  const stored: R2Object[] = [];
  let cursor: string | undefined;
  // Хранилище отдаёт список частями.
  do {
    const part = await files.list({ cursor });
    stored.push(...part.objects);
    cursor = part.truncated ? part.cursor : undefined;
  } while (cursor);
  const used = await usedImages(db);
  return stored
    .map(({ key, size, uploaded }) => ({
      file: key,
      bytes: size,
      saved_at: uploaded.toISOString(),
      canvas_id: used.get(key)?.canvas_id ?? null,
      rug_id: used.get(key)?.rug_id ?? null,
    }))
    .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
}
