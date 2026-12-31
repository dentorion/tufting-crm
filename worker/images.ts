// Картинки в хранилище: макеты полотен и фото ковров.
import type { R2Bucket } from "@cloudflare/workers-types";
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
