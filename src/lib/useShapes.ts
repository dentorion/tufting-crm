import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import { colorCode, parseColor } from "./color";
import { IMAGE_SIDE, readImage } from "./image";
import { TOLERANCE } from "./shapes";
import type { ShapesAnswer, ShapesQuery } from "./shapesWorker";

type Found = ShapesAnswer & { picture: HTMLCanvasElement };

/** Ковры на картинке. found: null, пока считаем первый раз. Новый расчёт заменяет прежний, когда готов. */
export function useShapes(file: Blob) {
  const [found, setFound] = useState<Found | null>(null),
    [error, setError] = useState(""),
    [tolerance, setTolerance] = useState(TOLERANCE.usual),
    [isManual, setManual] = useState(false),
    /** Цвет фона, пока его вписывают. null: показываем тот, по которому посчитано. */
    [typed, setTyped] = useState<string | null>(null);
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
    worker.onmessage = ({ data }: MessageEvent<ShapesAnswer>) => {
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
      send({ image: { data, width, height }, background: "auto", tolerance: TOLERANCE.usual });
    }, fail);
    return () => {
      isClosed = true;
      worker.terminate();
    };
  }, [file]);

  const code = found ? colorCode(found.color) : "",
    typedColor = typed === null ? null : parseColor(typed);
  return {
    found,
    error,
    tolerance,
    changeTolerance: (value: number) => {
      setTolerance(value);
      ask.current({ tolerance: value });
    },
    pickBackground: (point: { x: number; y: number }) => {
      setTyped(null);
      setManual(true);
      ask.current({ background: { point }, tolerance });
    },
    background: {
      text: typed ?? code,
      code: typedColor ? colorCode(typedColor) : code,
      isManual,
      isWrong: typed !== null && !typedColor,
      /** Такого цвета у края картинки нет. */
      isMissing: isManual && !!found && !found.hasBackground,
      change: (text: string) => {
        const color = parseColor(text);
        setTyped(text);
        setManual(true);
        if (color) ask.current({ background: { color }, tolerance });
      },
      /** Вписали: приводим к общему виду. */
      finish: () => typedColor && setTyped(colorCode(typedColor)),
      reset: () => {
        setTyped(null);
        setManual(false);
        ask.current({ background: "auto", tolerance });
      },
    },
  };
}
