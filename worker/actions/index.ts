import { adActions } from "./ads";
import { canvasActions } from "./canvases";
import { frameActions } from "./frames";
import { imageActions } from "./images";
import { normActions } from "./norms";
import { planActions } from "./plan";
import { productionActions } from "./production";
import { purchaseActions } from "./purchases";
import { rugActions } from "./rugs";
import { saleActions } from "./sales";
import { settingsActions } from "./settings";
import { shopActions } from "./shops";
import { stockActions } from "./stock";
import type { Actions } from "./types";
import { usageActions } from "./usage";

/** Все действия приложения. Имя действия — это и адрес запроса, и тип события в истории. */
export const actions: Actions = {
  ...purchaseActions,
  ...stockActions,
  ...shopActions,
  ...frameActions,
  ...canvasActions,
  ...rugActions,
  ...saleActions,
  ...adActions,
  ...planActions,
  ...productionActions,
  ...normActions,
  ...usageActions,
  ...imageActions,
  ...settingsActions,
};
