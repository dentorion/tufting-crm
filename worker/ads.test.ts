import { expect, test } from "vitest";
import { spentOnAds } from "../shared/ads";
import { act, d, get, stretched } from "./testing";

const AD = { rug_id: null, platform_id: "olx", type: "boost", status: "active", date: d, cost: 1500 };

test("реклама: потраченным считается только активная и завершённая, будущая дата лишь у запланированной и отменённой", async () => {
  for (const status of ["active", "finished", "planned", "cancelled"]) await act("ad.add", { ...AD, status });
  expect(spentOnAds((await get()).ads)).toBe(3000);

  const future = { ...AD, date: "2999-01-01" };
  for (const status of ["active", "finished"])
    expect((await act("ad.add", { ...future, status })).error).toBe("ad_future");
  let s = await act("ad.add", { ...future, status: "planned" });
  const ad_id = s.ads[0].id;
  expect((await act("ad.status", { ad_id, status: "active" })).error).toBe("ad_future");
  s = await act("ad.status", { ad_id, status: "cancelled" });
  expect(s.ads[0].status).toBe("cancelled");
  s = await act("undo", { seq: s.events[0].seq });
  expect(s.ads[0].status).toBe("planned");
  s = await act("ad.add", { ...AD, platform_id: null, type: "print", days: 7 });
  expect(s.ads.find((a: any) => a.type === "print")).toMatchObject({ platform_id: null, days: 7 });
  for (const wrong of [{ cost: -1 }, { days: 0 }, { type: "tv" }, { status: "" }])
    expect((await act("ad.add", { ...AD, ...wrong })).error).toBe("bad_input");
});

test("ковёр удалили: реклама остаётся с его названием, отмена возвращает связь", async () => {
  const canvas_id = await stretched();
  let s = await act("rug.add", { canvas_id, name: "Лиса", width_cm: 5, length_cm: 5 });
  const rug_id = s.rugs.at(-1).id;
  s = await act("ad.add", { ...AD, rug_id, comment: "первая" });
  const ad_id = s.ads.find((a: any) => a.rug_id === rug_id).id,
    ad = () => s.ads.find((a: any) => a.id === ad_id);
  s = await act("rug.remove", { rug_id });
  expect(ad()).toMatchObject({ rug_id: null, rug_name: "Лиса", cost: 1500 });
  s = await act("ad.edit", { ...AD, rug_name: " Лиса ", ad_id, cost: 1600 });
  expect(ad()).toMatchObject({ rug_name: "Лиса", cost: 1600 });
  for (let i = 0; i < 2; i++) s = await act("undo", { seq: s.events.find((e: any) => e.can_undo && !e.undone).seq });
  expect(ad()).toMatchObject({ rug_id, rug_name: "", cost: 1500 });
});

test("ковёр в рекламе: указать, сменить, отвязать с прежним названием, отменить", async () => {
  let s = await act("rug.enter", { step: "gifted", name: "Рыжий лис" });
  s = await act("rug.enter", { step: "sold", name: "Волна", price: 100, date: d });
  const [fox, wave] = s.rugs.slice(-2).map((r: any) => r.id);
  s = await act("ad.add", { ...AD, rug_name: "Лис рыжий", comment: "связь" });
  const ad = () => s.ads.find((a: any) => a.comment === "связь"),
    ad_id = ad().id;
  s = await act("ad.link", { ad_id, rug_id: fox });
  expect(ad()).toMatchObject({ rug_id: fox, rug_name: "Лис рыжий" });
  await act("ad.edit", { ...AD, ad_id, rug_id: fox, comment: "связь" });
  s = await act("ad.link", { ad_id, rug_id: wave });
  s = await act("ad.unlink", { ad_id });
  expect(ad()).toMatchObject({ rug_id: null, rug_name: "Лис рыжий" });
  expect((await act("ad.unlink", { ad_id })).error).toBe("wrong_stage");
  s = await act("undo", { seq: s.events[0].seq });
  expect(ad().rug_id).toBe(wave);

  // Ковёр, который ещё делают, не предлагаем и не принимаем.
  s = await act("rug.add", { canvas_id: s.canvases[0].id, name: "В работе", width_cm: 5, length_cm: 5 });
  expect((await act("ad.link", { ad_id, rug_id: s.rugs.at(-1).id })).error).toBe("wrong_stage");
});

test("убранная площадка остаётся в старой рекламе, но для новой её не выбрать", async () => {
  let s = await act("ad.add", AD);
  const ad_id = s.ads.at(-1).id;
  await act("platform.remove", { id: "olx" });
  expect((await act("ad.add", AD)).error).toBe("not_found");
  s = await act("ad.edit", { ...AD, ad_id, cost: 1 });
  expect(s.error).toBeUndefined();
  s = await act("ad.remove", { ad_id });
  expect(s.ads.some((a: any) => a.id === ad_id)).toBe(false);
});
