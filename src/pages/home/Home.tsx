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

/** Соседи рамы, пока рядом с меню тесно: поля меньше, чтобы блоки не стали выше её квадрата. */
const SNUG = "lg:max-xl:p-4";

/** С боковым меню (lg) квадрат рамы, «Заканчивается» и планы стоят в одном ряду, остаток ряда эти двое делят поровну.
 *  Когда рам больше, у них свой ряд, а «Заканчивается» и планы стоят парой под ними. */
const topRow = (frames: number): { row: string; cards?: string } =>
  frames > 1
    ? { row: "lg:grid-cols-2", cards: "lg:col-span-full" }
    : { row: "lg:grid-cols-[12.75rem_minmax(0,1fr)_minmax(0,1fr)]" };

/** Главная: здесь только раскладка, каждый блок в своём файле.
 *  Узкий экран: одна колонка. Шире: блоки парами поровну. Широкий: в тех же парах левый вдвое шире правого.
 *  В паре блоки одной высоты. В разметке порядок для экрана с боковым меню.
 *  Пока меню снизу, верхний ряд распадается (contents), и все блоки встают по своим номерам max-lg:order. */
export function Home() {
  const { s } = useApp();
  const top = topRow(activeFrames(s).length);
  return (
    <div className="grid grid-cols-1 gap-4 @half:grid-cols-2 @wide:grid-cols-3">
      <div className={`contents gap-4 lg:grid ${top.row} ${FULL}`}>
        <FrameCards className={`max-lg:@half:col-span-full ${top.cards ?? ""}`} />
        <LowStock className={`max-lg:order-3 ${SNUG}`} />
        <Production className={`max-lg:order-4 ${SNUG}`} />
      </div>
      <RugStages className={`max-lg:order-2 ${FULL}`} />
      <MaterialCosts className={`max-lg:order-5 ${MAIN}`} />
      <YarnStock className="max-lg:order-1 max-lg:@half:col-span-full" />
      <RecentEvents className={`max-lg:order-7 max-lg:@half:col-span-full ${MAIN}`} />
      <Sales className="max-lg:order-6" />
    </div>
  );
}
