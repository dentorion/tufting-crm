// Фото ковра из макета: вырезаем его по найденным границам, без фона, сетки и соседей.
import type { SpotMark } from "../../shared/mockup";
import type { Canvas, Rug } from "../../shared/types";
import { jpegOf } from "./image";
import { markedSpots } from "./mockupRugs";
import { findOnMockup, mockupFile } from "./savedMockup";
import type { Pixels, Shapes } from "./shapes";

/** Фон вырезки: на нём видно и белый, и чёрный ковёр в любой палитре. */
const BACKGROUND = [214, 211, 205];
/** Поле вокруг ковра, доля его большей стороны. */
const MARGIN = 0.05;

/** Один ковёр посередине ровного квадрата: на карточке фото квадратное, и длинный ковёр виден целиком. isMirrored: макет отражён, ковёр разворачиваем обратно. */
export function cutRug(image: Pixels, { shapes, owner }: Shapes, spots: number[], isMirrored: boolean) {
  const boxes = spots.map((i) => shapes[i].box),
    left = Math.min(...boxes.map((b) => b.left)),
    right = Math.max(...boxes.map((b) => b.right)),
    top = Math.min(...boxes.map((b) => b.top)),
    bottom = Math.max(...boxes.map((b) => b.bottom));
  const width = right - left + 1,
    height = bottom - top + 1,
    side = Math.ceil(Math.max(width, height) * (1 + 2 * MARGIN)),
    startX = Math.floor((side - width) / 2),
    startY = Math.floor((side - height) / 2),
    data = new Uint8ClampedArray(side * side * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...BACKGROUND, 255], i);
  const own = new Set(spots.map((i) => i + 1));
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const from = y * image.width + x;
      if (!own.has(owner[from])) continue;
      const column = startX + (isMirrored ? right - x : x - left);
      data.set(image.data.subarray(4 * from, 4 * from + 4), 4 * ((startY + y - top) * side + column));
    }
  return { data, width: side, height: side };
}

/** Фото уже есть или место на макете неизвестно: вырезать нечего. */
export const canCut = (canvas: Canvas, rug: Rug) => !!canvas.mockup && !!rug.spots && !rug.photo;

/** Вырезки для ковров без фото. Кого на макете не узнали, того в списке нет. */
export async function photosFromMockup(canvas: Canvas, rugs: Rug[]): Promise<{ rug: Rug; photo: Blob }[]> {
  const waiting = rugs.filter((r) => canCut(canvas, r));
  if (!waiting.length) return [];
  const found = await findOnMockup(await mockupFile(canvas.mockup!)),
    photos = [];
  for (const rug of waiting) {
    const spots = markedSpots(JSON.parse(rug.spots!) as SpotMark[], found, found.image);
    if (spots.length)
      photos.push({ rug, photo: await jpegOf(cutRug(found.image, found, spots, !!canvas.mockup_mirrored)) });
  }
  return photos;
}
