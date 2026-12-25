// Сдача пряжи одного вида. По этим правилам считают и форма (сразу показывает расход), и сервер.
type Taken = { id: string; full_g: number; weight_g: number };
type Settled =
  { error: "returned_too_many" | "weight_too_big" } | { error?: undefined; left: Map<string, number>; used: number };

/** whole: сколько целых мотков вернулось нетронутыми, leftovers: вес остатков. Всё остальное закончилось.
 *  Остаток достаётся самому лёгкому мотку, из которого он мог получиться. */
export function settle(taken: Taken[], whole: number, leftovers: number[]): Settled {
  const untouched = taken.filter((k) => k.weight_g === k.full_g).slice(0, whole);
  if (untouched.length < whole || whole + leftovers.length > taken.length) return { error: "returned_too_many" };
  const left = new Map(taken.map((k) => [k.id, 0]));
  for (const k of untouched) left.set(k.id, k.weight_g);
  const free = taken.filter((k) => !untouched.includes(k)).sort((a, b) => a.weight_g - b.weight_g);
  for (const grams of [...leftovers].sort((a, b) => b - a)) {
    const i = free.findIndex((k) => k.weight_g >= grams);
    if (i < 0) return { error: "weight_too_big" };
    left.set(free.splice(i, 1)[0].id, grams);
  }
  const used = taken.reduce((sum, k) => sum + k.weight_g - left.get(k.id)!, 0);
  return { left, used };
}
