import { useApp } from "../../lib/api";
import { activeFrames, planLine } from "../../lib/stock";
import { FrameCards } from "./FrameCards";
import { LOW_SHOWN, LowStock } from "./LowStock";
import { MaterialCosts } from "./MaterialCosts";
import { RecentEvents } from "./RecentEvents";
import { RugStages } from "./RugStages";
import { Sales } from "./Sales";
import { YarnPrice } from "./YarnPrice";
import { YarnStock } from "./YarnStock";

/** Главная: здесь только раскладка, каждый блок в своём файле. */
export function Home() {
  const { s } = useApp();
  const low = s.minimums.map((m) => planLine(s, m)).filter((l) => l.low);
  // Порядок в разметке как на телефоне. Где помещаются две колонки, верх раскладываем по местам:
  // слева рамы, справа «Заканчивается». Цена пряжи встаёт в ту колонку, которая короче:
  // под одну-две рамы, а если рам больше, то над «Заканчивается».
  const fewFrames = activeFrames(s).length <= 2;
  return (
    <div className="grid grid-cols-1 gap-4 @half:grid-cols-6 @half:grid-rows-[auto_1fr]">
      <div
        className={`@half:col-span-3 @half:col-start-1 @half:row-start-1 @wide:col-span-4 ${fewFrames ? "" : "@half:row-span-2"}`}
      >
        <FrameCards />
      </div>
      <LowStock
        low={low}
        planned={s.minimums.length > 0}
        className={`@half:col-span-3 @half:col-start-4 @wide:col-span-2 @wide:col-start-5 ${fewFrames ? "@half:row-span-2 @half:row-start-1" : "@half:row-start-2"} ${low.length < LOW_SHOWN ? "@half:self-start" : ""}`}
      />
      <RugStages />
      <MaterialCosts />
      <YarnPrice
        className={`@half:col-span-3 ${fewFrames ? "@half:col-start-1 @half:row-start-2 @wide:col-span-4" : "@half:col-start-4 @half:row-start-1 @wide:col-span-2 @wide:col-start-5"}`}
      />
      <YarnStock />
      <RecentEvents />
      <Sales />
    </div>
  );
}
