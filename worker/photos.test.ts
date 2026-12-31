import { expect, test } from "vitest";
import { act, app, d, env, get, user } from "./testing";

const PNG = [0x89, 0x50, 0x4e, 0x47],
  JPG = [0xff, 0xd8, 0xff, 0xe0];
const send = async (rugId: string, bytes: number[], request: string = crypto.randomUUID()): Promise<any> =>
  (
    await app.request(
      `/api/rugs/${rugId}/photo`,
      { method: "POST", headers: { "x-user": user, "x-request": request }, body: new Uint8Array(bytes) },
      env,
    )
  ).json();
const files = async (): Promise<string[]> => (await env.FILES.list()).objects.map((x: any) => x.key);
const rugOf = (s: any, name: string) => s.rugs.find((r: any) => r.name === name);
const enter = async (name: string) =>
  rugOf(await act("rug.enter", { step: "gifted", name, comment: "", date: d }), name).id as string;

test("фото: одно на ковёр, замена и удаление убирают прежний файл, отмены у них нет", async () => {
  const id = await enter("Лиса");
  let s = await send(id, PNG);
  const first = rugOf(s, "Лиса").photo;
  expect(await files()).toEqual([first]);
  expect(s.events[0]).toMatchObject({ type: "rug.photo_add", can_undo: 0, data: { rug: "Лиса" } });

  const request = crypto.randomUUID();
  s = await send(id, JPG, request);
  const second = rugOf(s, "Лиса").photo;
  expect(second).toMatch(/\.jpg$/);
  expect(await files()).toEqual([second]);
  expect(s.events[0].type).toBe("rug.photo_replace");
  // Повтор того же запроса: ни второй записи, ни лишнего файла.
  expect(rugOf(await send(id, JPG, request), "Лиса").photo).toBe(second);
  expect(await files()).toEqual([second]);

  s = await act("rug.photo_remove", { rug_id: id });
  expect([rugOf(s, "Лиса").photo, await files(), s.events[0].can_undo]).toEqual([null, [], 0]);
  expect((await act("rug.photo_remove", { rug_id: id })).error).toBe("not_found");
});

test("отказ оставляет прежнее фото и не оставляет лишних файлов", async () => {
  const id = await enter("Кот"),
    kept = rugOf(await send(id, PNG), "Кот").photo;
  // HEIC начинается не так, как JPG и PNG.
  expect((await send(id, [0, 0, 0, 24, 102, 116, 121, 112])).error).toBe("bad_image");
  expect((await send("нет такого", PNG)).error).toBe("not_found");
  // Запись в базу не удалась.
  await env.DB.prepare(
    "CREATE TRIGGER broken BEFORE UPDATE ON rug_photos BEGIN SELECT RAISE(ABORT, 'сбой'); END",
  ).run();
  expect((await send(id, JPG)).error).toBe("server");
  await env.DB.prepare("DROP TRIGGER broken").run();
  expect(rugOf(await get(), "Кот").photo).toBe(kept);
  expect(await files()).toEqual([kept]);
});

test("отмена других действий фото не трогает, а вместе с ковром оно пропадает", async () => {
  const id = await enter("Сова");
  let s = await act("gift.edit", { rug_id: id, comment: "маме", date: d });
  s = await send(id, PNG);
  const photo = rugOf(s, "Сова").photo,
    last = () => s.events.find((e: any) => e.can_undo && !e.undone).seq;
  s = await act("undo", { seq: last() });
  expect(rugOf(s, "Сова")).toMatchObject({ photo, gift_comment: "" });
  // Отменили само добавление ковра.
  s = await act("undo", { seq: last() });
  expect([rugOf(s, "Сова"), (await files()).includes(photo)]).toEqual([undefined, false]);

  const other = await enter("Ёж"),
    file = rugOf(await send(other, PNG), "Ёж").photo;
  s = await act("rug.remove", { rug_id: other });
  expect((await files()).includes(file)).toBe(false);
  s = await act("undo", { seq: s.events[0].seq });
  expect(rugOf(s, "Ёж").photo).toBeNull();
});
