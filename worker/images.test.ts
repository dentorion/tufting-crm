import { expect, test } from "vitest";
import { act, app, d, env, get, stretched, user } from "./testing";

const PNG = [0x89, 0x50, 0x4e, 0x47];
const upload = async (path: string): Promise<any> =>
  (
    await app.request(
      `/api/${path}`,
      {
        method: "POST",
        headers: { "x-user": user, "x-request": crypto.randomUUID() },
        body: new Uint8Array(PNG),
      },
      env,
    )
  ).json();
const images = async (): Promise<any[]> => (await app.request("/api/images", {}, env)).json() as any;

test("графика: видно, где картинка стоит, удаляются только лишние, отмена не ставит удалённый макет", async () => {
  const canvas_id = await stretched(),
    setMockup = async () => (await upload(`canvases/${canvas_id}/mockup`)).canvases[0].mockup as string;
  const first = await setMockup(),
    second = await setMockup();
  let s = await act("rug.enter", { step: "gifted", name: "Лиса", comment: "", date: d });
  const rug_id = s.rugs.find((r: any) => r.name === "Лиса").id,
    photo = (await upload(`rugs/${rug_id}/photo`)).rugs.find((r: any) => r.id === rug_id).photo;

  const list = await images(),
    of = (file: string) => list.find((x) => x.file === file);
  expect(list).toHaveLength(3);
  expect(of(first)).toMatchObject({ canvas_id: null, rug_id: null, bytes: PNG.length });
  expect(of(second)).toMatchObject({ canvas_id, rug_id: null });
  expect(of(photo)).toMatchObject({ canvas_id: null, rug_id });

  // Среди лишних оказалась нужная: не удаляется ничего.
  for (const used of [second, photo])
    expect((await act("images.remove", { files: [first, used] })).error).toBe("image_used");
  expect((await act("images.remove", { files: [] })).error).toBe("bad_input");
  expect(await images()).toHaveLength(3);

  s = await act("images.remove", { files: [first] });
  expect(s.events[0]).toMatchObject({ type: "images.remove", can_undo: 0, data: { count: 1 } });
  expect((await images()).map((x) => x.file).sort()).toEqual([second, photo].sort());

  const undo = async () => act("undo", { seq: s.events.find((e: any) => e.can_undo && !e.undone).seq });
  s = await undo(); // ковёр внесли
  s = await undo(); // второй макет: первого уже нет
  expect(s.canvases[0]).toMatchObject({ mockup: null, mockup_mirrored: null });
});

test("графика: пока прежний макет не удалили, отмена его возвращает", async () => {
  const path = `canvases/${(await get()).canvases[0].id}/mockup`,
    before = (await upload(path)).canvases[0].mockup,
    { events } = await upload(path);
  expect((await act("undo", { seq: events[0].seq })).canvases[0].mockup).toBe(before);
});
