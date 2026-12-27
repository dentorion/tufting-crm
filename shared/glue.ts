// Взвешивание банки клея вместе с тарой. По этим правилам считают и форма, и сервер.
type Can = { full_g: number; left_g: number; tare_g: number | null };

/** Банку ещё не взвешивали и ничего из неё не списывали. */
export const isNewCan = (c: Can) => c.tare_g === null && c.left_g === c.full_g;

/** Сколько клея в банке, если она весит столько. Пока вес пластика неизвестен, это вес самого клея. 0: банка закончилась. */
export function glueIn(can: Can, weight: number): { error?: "can_too_light" | "glue_before_high"; net: number } {
  const net = weight && weight - (can.tare_g ?? 0);
  if (net < 0) return { error: "can_too_light", net };
  return net > can.full_g ? { error: "glue_before_high", net } : { net };
}

type Weighed =
  | { error: "glue_before_low" | "glue_before_high" | "glue_after_high" | "glue_after_low" }
  /** fix: насколько остаток разошёлся с учётом ещё до проклейки. used: ушло на полотно. left: осталось клея. */
  | { error?: undefined; tare: number; fix: number; used: number; left: number };

/** before и after: вес банки с клеем до и после. after = null: банка закончилась. */
export function weigh(can: Can, before: number, after: number | null): Weighed {
  // Новую банку взвешивают впервые: всё, что тяжелее клея, это пластик.
  const tare = can.tare_g ?? before - can.left_g,
    { error, net } = glueIn({ ...can, tare_g: tare }, before);
  if (tare < 0 || net <= 0) return { error: "glue_before_low" };
  if (error === "glue_before_high") return { error };
  const left = after === null ? 0 : after - tare;
  if (left < 0) return { error: "glue_after_low" };
  if (left >= net) return { error: "glue_after_high" };
  return { tare, fix: net - can.left_g, used: net - left, left };
}
