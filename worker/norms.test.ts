import { expect, test } from "vitest";
import { act, get } from "./testing";

const norms = (s: any) => Object.fromEntries(s.rug_norms.map((n: any) => [n.id, n.qty]));

test("расход на ковёр: ноль это значение, пустое поле снимает расход, отмена возвращает", async () => {
  let s = await act("norms.save", { canvas: 6400, stick: 0 });
  expect(norms(s)).toEqual({ canvas: 6400, stick: 0 });
  s = await act("norms.save", { canvas: 10_000, yarn: 900 });
  expect(norms(s)).toEqual({ canvas: 10_000, yarn: 900 });
  expect(s.events[0].data.norms).toEqual([
    { kind: "canvas", qty: 10_000 },
    { kind: "yarn", qty: 900 },
    { kind: "stick", qty: null },
  ]);
  s = await act("undo", { seq: s.events[0].seq });
  expect(norms(s)).toEqual({ canvas: 6400, stick: 0 });
  for (const wrong of [-1, 1.5, null, "5"]) expect((await act("norms.save", { yarn: wrong })).error).toBe("bad_input");
  expect(norms(await get())).toEqual({ canvas: 6400, stick: 0 });
});
