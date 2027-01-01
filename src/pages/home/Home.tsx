import { useApp } from "../../lib/api";
import { activeFrames } from "../../lib/stock";
import { FrameCards } from "./FrameCards";
import { LowStock } from "./LowStock";
import { MaterialCosts } from "./MaterialCosts";
import { RecentEvents } from "./RecentEvents";
import { RugStages } from "./RugStages";
import { Sales } from "./Sales";
import { YarnStock } from "./YarnStock";

/** Во всю ширину страницы. */
const FULL = "@half:col-span-full";
/** Левый блок пары. На широком экране он вдвое шире правого. */
const MAIN = "@wide:col-span-2";

/** С боковым меню (lg) рамы и «Заканчивается» стоят в одном ряду. Двум рамам для этого нужен широкий экран,
 *  а если их больше, у них всегда свой ряд. */
function topRow(frames: number): { row: string; cards?: string } {
  if (frames > 2) return { row: "" };
  return frames === 2
    ? { row: "@wide:grid-cols-3", cards: "@wide:col-span-2" }
    : { row: "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" };
}

/** Главная: здесь только раскладка, каждый блок в своём файле.
 *  Узкий экран: одна колонка. Шире: блоки парами поровну. Широкий: в тех же парах левый вдвое шире правого.
 *  Порядок блоков везде один, в паре они одной высоты. */
export function Home() {
  const { s } = useApp();
  const top = topRow(activeFrames(s).length);
  return (
    <div className="grid grid-cols-1 gap-4 @half:grid-cols-2 @wide:grid-cols-3">
      <div className={`grid grid-cols-1 gap-4 ${top.row} ${FULL}`}>
        <FrameCards className={top.cards} />
        <LowStock />
      </div>
      <RugStages className={FULL} />
      <MaterialCosts className={MAIN} />
      <YarnStock />
      <RecentEvents className={MAIN} />
      <Sales />
    </div>
  );
}
