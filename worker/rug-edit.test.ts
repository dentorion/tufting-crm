import { expect, test } from "vitest";
import { act, buy, d, get, YARN } from "./testing";

const undo = async () => act("undo", { seq: (await get()).events.find((e: any) => e.can_undo && !e.undone).seq });
const without = ({ events: _, events_total: __, ...s }: any) => s;
const rugOf = (s: any, id: string) => s.rugs.find((r: any) => r.id === id);

test("ковёр на раме можно изменить и удалить, пока на него ничего не ушло", async () => {
  await buy({ kind: "canvas", name: "Полотно", qty: 10_000, total: 0 });
  let s = await buy({ ...YARN, qty: 1, total: 1000 });
  const skein = s.skeins.at(-1);
  s = await act("frame.add", { name: "Рама правок", width_cm: 100, length_cm: 100, work_w_cm: 90, work_l_cm: 60 });
  const frame_id = s.frames.find((f: any) => f.name === "Рама правок").id,
    material_id = s.materials.find((m: any) => m.kind === "canvas" && m.qty >= 10_000).id;
  s = await act("canvas.stretch", { frame_id, number: 900, date: d, material_id });
  const canvas_id = s.canvases.find((c: any) => c.number === 900).id;
  s = await act("rug.add", { canvas_id, name: "Луна", width_cm: 40, length_cm: 40 });
  const rug_id = s.rugs.find((r: any) => r.canvas_id === canvas_id).id;

  // Размер проверяется по рабочей зоне в обоих положениях.
  const before = await get();
  expect((await act("rug.edit", { rug_id, name: "Луна", width_cm: 91, length_cm: 40 })).error).toBe("rug_too_big");
  expect((await act("rug.edit", { rug_id, name: " ", width_cm: 40, length_cm: 40 })).error).toBeTruthy();
  s = await act("rug.edit", { rug_id, name: "Месяц", width_cm: 60, length_cm: 90 });
  expect(rugOf(s, rug_id)).toMatchObject({ name: "Месяц", width_cm: 60, length_cm: 90 });
  expect(without(await undo())).toEqual(without(before));

  // Взятую пряжу сначала возвращают. Вернули нетронутой: ковёр снова можно удалить.
  await act("skein.take", { rug_id, skein_ids: [skein.id] });
  expect((await act("rug.remove", { rug_id })).error).toBe("rug_has_yarn");
  await act("skein.back", { rug_id, skeins: [{ skein_id: skein.id, weight_g: skein.weight_g }] });
  const untouched = await get();
  expect(rugOf(await act("rug.remove", { rug_id }), rug_id)).toBeUndefined();
  expect(without(await undo())).toEqual(without(untouched));

  // Пряжа израсходована: удалить нельзя, изменить можно.
  await act("skein.take", { rug_id, skein_ids: [skein.id] });
  await act("skein.back", { rug_id, skeins: [{ skein_id: skein.id, weight_g: skein.weight_g - 10 }] });
  expect((await act("rug.remove", { rug_id })).error).toBe("rug_used");

  // Снят с рамы: рабочая зона больше не мешает.
  await act("canvas.unframe", { canvas_id, no_weight: true });
  s = await act("rug.edit", { rug_id, name: "Луна", width_cm: 100, length_cm: 40 });
  expect(rugOf(s, rug_id)).toMatchObject({ width_cm: 100, stage: "wait_shear" });
  expect((await act("rug.remove", { rug_id })).error).toBe("rug_used");
});
