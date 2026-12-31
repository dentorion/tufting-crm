import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { IMAGE_SIDE, readImage } from "./image";
import { type Shapes, TOLERANCE } from "./shapes";
import type { ShapesQuery } from "./shapesWorker";

type Found = Shapes & { picture: HTMLCanvasElement };

/** Ковры на картинке. found: null, пока считаем первый раз. Новый расчёт заменяет прежний, когда готов. */
export function useShapes(file: Blob) {
  const [found, setFound] = useState<Found | null>(null),
    [error, setError] = useState(""),
    [tolerance, setTolerance] = useState(TOLERANCE.usual);
  const ask = useRef<(query: ShapesQuery) => void>(() => {});

  useEffect(() => {
    const worker = new Worker(new URL("./shapesWorker.ts", import.meta.url), { type: "module" });
    let picture: HTMLCanvasElement,
      isBusy = false,
      next: ShapesQuery | null = null,
      isClosed = false;
    const fail = () => {
      if (!isClosed) setError(t("err.bad_image"));
    };
    const send = (query: ShapesQuery) => {
      // Ползунок двигают быстрее, чем считается: из ожидающих нужен только последний вопрос.
      if (isBusy) next = { ...next, ...query };
      else {
        isBusy = true;
        worker.postMessage(query);
      }
    };
    worker.onerror = fail;
    worker.onmessage = ({ data }: MessageEvent<Shapes>) => {
      setFound({ ...data, picture });
      isBusy = false;
      if (next) send(next);
      next = null;
    };
    readImage(file, IMAGE_SIDE.shapes).then((canvas) => {
      if (isClosed) return;
      picture = canvas;
      const { data, width, height } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
      ask.current = send;
      send({ image: { data, width, height }, tolerance: TOLERANCE.usual });
    }, fail);
    return () => {
      isClosed = true;
      worker.terminate();
    };
  }, [file]);

  return {
    found,
    error,
    tolerance,
    changeTolerance: (value: number) => {
      setTolerance(value);
      ask.current({ tolerance: value });
    },
    pickBackground: (point: { x: number; y: number }) => ask.current({ point, tolerance }),
  };
}
