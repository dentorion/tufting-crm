import type { R2Bucket } from "@cloudflare/workers-types";
import { isOnFrame } from "../shared/domain";
import { must } from "./errors";
import type { Tx } from "./tx";

/** Тип картинки по первым байтам: имени файла и заголовкам не верим. */
function imageType(body: ArrayBuffer): "jpg" | "png" | null {
  const head = new Uint8Array(body.slice(0, 4)),
    startsWith = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (startsWith(0xff, 0xd8, 0xff)) return "jpg";
  return startsWith(0x89, 0x50, 0x4e, 0x47) ? "png" : null;
}

/** Макет полотна. Старый файл не удаляем, чтобы работала отмена. key: имя нового файла, data: подробности для истории. */
export async function saveMockup(tx: Tx, files: R2Bucket, canvasId: string, body: ArrayBuffer) {
  const ext = imageType(body);
  must(ext, "bad_image");
  const canvas = await tx.get("canvases", canvasId);
  must(isOnFrame(canvas), "wrong_stage");
  const key = `${crypto.randomUUID()}.${ext}`;
  await files.put(key, body);
  tx.update("canvases", canvas, { mockup: key });
  return { key, data: { number: canvas.number } };
}
