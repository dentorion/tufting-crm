import { useEffect, useRef } from "react";
import { t } from "../../i18n";
import type { Shapes } from "../../lib/shapes";

/** Цвета ковров на картинке. Ковёр узнают ещё и по номеру, поэтому дальше цвета повторяются. */
const COLORS = ["#2f7de1", "#e8590c", "#2b9a5b", "#c2359b", "#d9a400", "#7a4fd6", "#0f9ba8", "#d6334c"] as const;
export const shapeColor = (rug: number) => COLORS[rug % COLORS.length];
/** Насколько цвет ковра закрывает рисунок. */
const TINT = 0.55;
const LABEL_SHARE = 1 / 14;

type Props = {
  found: Shapes & { picture: HTMLCanvasElement };
  /** Номер ковра для каждого места, null: место не ковёр. */
  rugOf: (number | null)[];
  mirrored: boolean;
  /** Точка картинки и место под ней, считая с единицы. 0: фон. */
  onPick: (point: { x: number; y: number }, spot: number) => void;
};
/** Макет, где каждый ковёр залит своим цветом и подписан номером. */
export function MockupPicture({ found, rugOf, mirrored, onPick }: Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    { picture, owner, shapes } = found,
    { width, height } = picture,
    key = rugOf.join();
  useEffect(() => {
    const g = ref.current!.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (mirrored) g.setTransform(-1, 0, 0, 1, width, 0);
    g.drawImage(picture, 0, 0);
    const image = g.getImageData(0, 0, width, height),
      colors = rugOf.map(
        (rug) =>
          rug !== null &&
          shapeColor(rug)
            .match(/\w\w/g)!
            .map((x) => parseInt(x, 16)),
      );
    for (let p = 0; p < owner.length; p++) {
      const color = owner[p] > 0 && colors[owner[p] - 1];
      if (!color) continue;
      const x = p % width,
        at = 4 * (mirrored ? p - x + width - 1 - x : p);
      for (let i = 0; i < 3; i++) image.data[at + i] += (color[i] - image.data[at + i]) * TINT;
    }
    g.putImageData(image, 0, 0);

    g.setTransform(1, 0, 0, 1, 0, 0);
    const size = Math.max(width, height) * LABEL_SHARE;
    g.font = `700 ${size * 0.62}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    shapes.forEach(({ box }, i) => {
      if (rugOf[i] === null) return;
      const middle = (box.left + box.right) / 2,
        x = mirrored ? width - middle : middle,
        y = (box.top + box.bottom) / 2;
      g.fillStyle = "#1f1e1c";
      g.beginPath();
      g.arc(x, y, size / 2, 0, 2 * Math.PI);
      g.fill();
      g.fillStyle = "#fff";
      g.fillText(String(i + 1), x, y);
    });
    // rugOf каждый раз новый список, сравниваем его содержимое.
  }, [found, key, mirrored]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={t("mockup.title")}
      width={width}
      height={height}
      className="mx-auto max-h-[50dvh] max-w-full cursor-pointer rounded-xl bg-raised"
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const along = Math.min(width - 1, Math.floor(((e.clientX - box.left) / box.width) * width)),
          x = mirrored ? width - 1 - along : along,
          y = Math.min(height - 1, Math.floor(((e.clientY - box.top) / box.height) * height));
        onPick({ x, y }, owner[y * width + x]);
      }}
    />
  );
}
