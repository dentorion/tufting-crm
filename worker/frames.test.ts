import { expect, test } from "vitest";
import { act, app, buy, d, env, get, user, YARN } from "./testing";

// Второй и третий тесты продолжают первый: им нужно натянутое полотно.
test("двое берут один моток одновременно: получает только один", async () => {
  let s = await buy({
    ...YARN,
    color: "Ц",
    qty: 1,
    total: 0,
  });
  s = await buy({
    kind: "canvas",
    name: "к",
    qty: 100,
    total: 0,
  });
  s = await act("frame.add", { name: "Р", width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 });
  s = await act("canvas.stretch", { frame_id: s.frames[0].id, number: 1, date: d, material_id: s.materials[0].id });
  s = await act("rug.add", { canvas_id: s.canvases[0].id, name: "А", width_cm: 1, length_cm: 1 });
  const p = { rug_id: s.rugs[0].id, skein_ids: [s.skeins[0].id] };
  const res = await Promise.all([act("skein.take", p), act("skein.take", p)]);
  expect(res.filter((x) => x.error === "skein_busy")).toHaveLength(1);
});

test("на второй раме своё полотно; порванное списывается с коврами, рама свободна", async () => {
  let s = await buy({
    kind: "canvas",
    name: "второе",
    qty: 200,
    total: 0,
  });
  const material_id = s.materials.find((m: any) => m.name === "второе").id;
  s = await act("frame.add", { name: "Вторая", width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 });
  const frame_id = s.frames.find((f: any) => f.name === "Вторая").id;
  s = await act("canvas.stretch", { frame_id, number: 2, date: d, material_id });
  expect(s.canvases.filter((c: any) => c.stage === "tufting")).toHaveLength(2);
  const first = s.canvases.find((c: any) => c.number === 1),
    rug = s.rugs[0],
    skein = s.skeins[0];
  expect((await act("canvas.tear", { canvas_id: first.id })).error).toBe("return_yarn_all");
  await act("skein.return", { rug_id: rug.id, yarns: [{ yarn_id: skein.yarn_id, full_g: 100, whole: 0, left: [70] }] });
  s = await act("canvas.tear", { canvas_id: first.id });
  expect(s.rugs[0]).toMatchObject({ stage: "scrapped", yarn_g: 30 });
  expect(s.canvases.map((c: any) => c.stage)).toEqual(["tufting", "torn"]);
  expect((await act("rug.add", { canvas_id: first.id, name: "Б", width_cm: 1, length_cm: 1 })).error).toBe(
    "wrong_stage",
  );
  s = await act("frame.remove", { frame_id: first.frame_id });
  expect(s.error).toBeUndefined();
});

test("макет: загрузка, просмотр, отмена и отказ чужим файлам", async () => {
  const c = (await get()).canvases.find((x: any) => x.stage === "tufting");
  const send = (bytes: number[]) =>
    app.request(
      `/api/canvases/${c.id}/mockup`,
      { method: "POST", headers: { "x-user": user }, body: new Uint8Array(bytes) },
      env,
    );
  expect(((await (await send([60, 115, 118, 103])).json()) as any).error).toBe("bad_image");
  let s: any = await (await send([0x89, 0x50, 0x4e, 0x47, 1, 2])).json();
  const key = s.canvases.find((x: any) => x.id === c.id).mockup;
  const file = await app.request(`/api/files/${key}`, {}, env);
  expect(file.headers.get("content-type")).toBe("image/png");
  expect((await file.arrayBuffer()).byteLength).toBe(6);
  expect((await app.request("/api/files/00.png", {}, env)).status).toBe(404);
  s = await act("undo", { seq: s.events[0].seq });
  expect(s.canvases.find((x: any) => x.id === c.id).mockup).toBeNull();
});

test("удаление рамы: с коврами нельзя, с пустым полотном можно, отмена возвращает оба, имя свободно", async () => {
  let s = await buy({ kind: "canvas", name: "Для рамы", qty: 1000, total: 1000 });
  const material_id = s.materials.find((m: any) => m.name === "Для рамы").id,
    size = { width_cm: 10, length_cm: 10, work_w_cm: 9, work_l_cm: 9 };
  s = await act("frame.add", { name: "Лишняя", ...size });
  const frame_id = s.frames.find((f: any) => f.name === "Лишняя").id,
    frame = () => s.frames.find((f: any) => f.id === frame_id);
  s = await act("canvas.stretch", { frame_id, number: 700, date: d, material_id });
  const canvas_id = s.canvases.find((c: any) => c.number === 700).id,
    canvas = () => s.canvases.find((c: any) => c.id === canvas_id);

  // Без номера полотна и с чужим номером рама не удаляется.
  expect((await act("frame.remove", { frame_id })).error).toBe("frame_busy");
  expect((await act("frame.remove", { frame_id, canvas_id: "другое" })).error).toBe("frame_busy");

  s = await act("rug.add", { canvas_id, name: "Раз", width_cm: 4, length_cm: 4 });
  expect((await act("frame.remove", { frame_id, canvas_id })).error).toBe("frame_has_rugs");
  s = await act("undo", { seq: s.events[0].seq });

  s = await act("frame.remove", { frame_id, canvas_id });
  expect(frame()).toMatchObject({ removed: 1, name: "Лишняя" });
  expect(canvas()).toMatchObject({ stage: "torn", frame_id });
  expect(s.events[0].data).toMatchObject({ name: "Лишняя", number: 700 });
  s = await act("undo", { seq: s.events[0].seq });
  expect([frame().removed, canvas().stage]).toEqual([0, "tufting"]);

  await act("frame.remove", { frame_id, canvas_id });
  s = await act("frame.add", { name: "Лишняя", ...size });
  const same = s.frames.filter((f: any) => f.name === "Лишняя");
  expect(same.map((f: any) => f.removed).sort()).toEqual([0, 1]);
});
