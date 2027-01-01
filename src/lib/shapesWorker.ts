// Ищет ковры на макете отдельно от экрана: на телефоне это около секунды, и кнопки не должны замирать.
import type { Rgb } from "./color";
import {
  type Background,
  backgroundAt,
  backgroundLike,
  findBackground,
  findShapes,
  type Pixels,
  type Shapes,
} from "./shapes";

/** Где взять фон: найти самим, у точки, которую показал человек, или по вписанному цвету. */
type BackgroundQuery = "auto" | { point: { x: number; y: number } } | { color: Rgb };
/** Картинку присылают один раз. Без background фон остаётся прежним. */
export type ShapesQuery = { image?: Pixels; background?: BackgroundQuery; tolerance: number };
/** color: какой цвет посчитан фоном. */
export type ShapesAnswer = Shapes & { color: Rgb };

function backgroundBy(query: BackgroundQuery): Background {
  if (query === "auto") return findBackground(image);
  return "point" in query ? backgroundAt(image, query.point.x, query.point.y) : backgroundLike(image, query.color);
}

let image: Pixels, background: Background;
self.onmessage = ({ data }: MessageEvent<ShapesQuery>) => {
  if (data.image) image = data.image;
  if (data.background) background = backgroundBy(data.background);
  const answer: ShapesAnswer = { ...findShapes(image, background, data.tolerance), color: background.color };
  self.postMessage(answer, { transfer: [answer.owner.buffer] });
};
