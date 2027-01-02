import { must } from "../errors";
import { usedImages } from "../images";
import { text, uniqueList } from "../input";
import type { ActionGroup } from "./types";

/** Столько файлов хранилище удаляет за один раз. */
const MAX_FILES = 1000;
const MAX_FILE_NAME = 50;

export const imageActions = {
  /** Удаляет картинки, которые нигде не используются. Отмены нет: файлов больше не будет. */
  async "images.remove"(tx, p) {
    const files = uniqueList(p.files, MAX_FILES).map((x) => text(x, MAX_FILE_NAME)),
      used = await usedImages(tx.db);
    must(!files.some((x) => used.has(x)), "image_used");
    tx.droppedFiles.push(...files);
    return { count: files.length };
  },
} satisfies ActionGroup;
