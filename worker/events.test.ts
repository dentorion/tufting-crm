import { expect, test } from "vitest";
import type { EventsPage } from "../shared/types";
import { act, app, env, get } from "./testing";

const read = async (query: object) => {
  const res = await app.request(`/api/events?${new URLSearchParams(query as Record<string, string>)}`, {}, env);
  return { status: res.status, page: (await res.json()) as EventsPage };
};

test("история по дням: начало входит, конец нет, число найденных не зависит от показанной части", async () => {
  const size = { width_cm: 10, length_cm: 10, work_w_cm: 8, work_l_cm: 8 };
  for (const name of ["Первая", "Вторая", "Третья", "Четвёртая"]) await act("frame.add", { name, ...size });
  const { events } = await get(),
    seqs: number[] = events.map((e: any) => e.seq);
  const times = [
    "2026-12-25T23:00:00.000Z",
    "2026-12-25T22:59:59.999Z",
    "2026-12-24T23:00:00.000Z",
    "2026-12-24T22:59:59.999Z",
  ];
  await env.DB.batch(times.map((at, i) => env.DB.prepare("UPDATE events SET at = ? WHERE seq = ?").bind(at, seqs[i])));

  const day = { from: "2026-12-24T23:00:00.000Z", to: "2026-12-25T23:00:00.000Z" };
  const { page } = await read(day);
  expect(page.events.map((e) => e.seq)).toEqual([seqs[1], seqs[2]]);
  expect(page.total).toBe(2);
  const { page: rest } = await read({ ...day, before: String(seqs[1]) });
  expect([rest.events.map((e) => e.seq), rest.total]).toEqual([[seqs[2]], 2]);
  expect((await read({})).page.total).toBe(4);

  // Одно из двух действий за день сделал другой человек.
  await env.DB.batch([
    env.DB.prepare("INSERT INTO users (id, name, icon) VALUES ('other', 'Второй', 'woman')"),
    env.DB.prepare("UPDATE events SET user_id = 'other' WHERE seq = ?").bind(seqs[2]),
  ]);
  const { page: others } = await read({ ...day, user: "other" });
  expect([others.events.map((e) => [e.seq, e.user]), others.total]).toEqual([[[seqs[2], "Второй"]], 1]);
  expect((await read({ user: "test" })).page.total).toBe(3);
  expect((await read({ user: "other", before: String(seqs[2]) })).page).toEqual({ events: [], total: 1 });
  for (const wrong of [{ from: "вчера" }, { to: "2026-12-24" }, { before: "x" }])
    expect((await read(wrong)).status).toBe(400);
});
