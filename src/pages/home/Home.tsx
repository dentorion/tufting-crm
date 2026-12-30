import { FrameCards } from "./FrameCards";
import { LowStock } from "./LowStock";
import { MaterialCosts } from "./MaterialCosts";
import { RecentEvents } from "./RecentEvents";
import { RugStages } from "./RugStages";
import { Sales } from "./Sales";
import { YarnPrice } from "./YarnPrice";
import { YarnStock } from "./YarnStock";

/** Во всю ширину страницы. */
const FULL = "@half:col-span-full";
/** Левый блок пары. На широком экране он вдвое шире правого. */
const MAIN = "@wide:col-span-2";

/** Главная: здесь только раскладка, каждый блок в своём файле.
 *  Узкий экран: одна колонка. Шире: блоки парами поровну. Широкий: в тех же парах левый вдвое шире правого.
 *  Порядок блоков везде один, в паре они одной высоты. */
export function Home() {
  return (
    <div className="grid grid-cols-1 gap-4 @half:grid-cols-2 @wide:grid-cols-3">
      <FrameCards className={FULL} />
      <LowStock className={MAIN} />
      <YarnPrice />
      <RugStages className={FULL} />
      <MaterialCosts className={MAIN} />
      <YarnStock />
      <RecentEvents className={MAIN} />
      <Sales />
    </div>
  );
}
