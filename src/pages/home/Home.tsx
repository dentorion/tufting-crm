import { useApp } from "../../lib/api";
import { activeFrames } from "../../lib/stock";
import { FrameCards } from "./FrameCards";
import { LowStock } from "./LowStock";
import { MaterialCosts } from "./MaterialCosts";
import { Production } from "./Production";
import { RecentEvents } from "./RecentEvents";
import { RugStages } from "./RugStages";
import { Sales } from "./Sales";
import { YarnStock } from "./YarnStock";

/** Во всю ширину страницы. */
const FULL = "@half:col-span-full";
/** Левый блок пары. На широком экране он вдвое шире правого. */
const MAIN = "@wide:col-span-2";

/** С боковым меню (lg) рама, «Заканчивается» и планы стоят в одном ряду. Макету на карточке рамы нужно не меньше 11rem.
 *  Когда рам больше, у них свой ряд, а «Заканчивается» и планы стоят парой под ними. */
const topRow = (frames: number): { row: string; cards?: string } =>
  frames > 1
    ? { row: "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]", cards: "lg:col-span-full" }
    : { row: "lg:grid-cols-[minmax(11rem,2fr)_minmax(0,4fr)_minmax(0,3fr)]" };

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
        <Production />
      </div>
      <RugStages className={FULL} />
      <MaterialCosts className={MAIN} />
      <YarnStock />
      <RecentEvents className={MAIN} />
      <Sales />
    </div>
  );
}
