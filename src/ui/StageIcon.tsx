import type { RugStep } from "../../shared/domain";
import { stageColor, stageIcon } from "../lib/icons";

/** Значок этапа ковра в цвете этого этапа. */
export function StageIcon({ step }: { step: RugStep }) {
  const Icon = stageIcon[step];
  return <Icon aria-hidden className={`size-4 shrink-0 ${stageColor[step]}`} />;
}
