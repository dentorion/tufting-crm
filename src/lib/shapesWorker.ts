// Ищет ковры на макете отдельно от экрана: на телефоне это около секунды, и кнопки не должны замирать.
import { type Background, backgroundAt, findBackground, findShapes, type Pixels } from "./shapes";

/** Картинку присылают один раз. point: человек показал фон. */
export type ShapesQuery = { image?: Pixels; point?: { x: number; y: number }; tolerance: number };

let image: Pixels, background: Background;
self.onmessage = ({ data }: MessageEvent<ShapesQuery>) => {
  if (data.image) {
    image = data.image;
    background = findBackground(image);
  }
  if (data.point) background = backgroundAt(image, data.point.x, data.point.y);
  const answer = findShapes(image, background, data.tolerance);
  self.postMessage(answer, { transfer: [answer.owner.buffer] });
};
