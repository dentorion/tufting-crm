import { afterEach, expect, test, vi } from "vitest";
import { request } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("номер запроса прежний только у повтора того же действия, на которое не пришёл ответ", async () => {
  vi.useFakeTimers();
  const ids: string[] = [];
  let online = false;
  vi.stubGlobal("fetch", async (_: string, { headers }: { headers: Record<string, string> }) => {
    ids.push(headers["x-request"]);
    if (!online) throw new TypeError("Failed to fetch");
    return Response.json({});
  });
  const send = async (body: object) => {
    await request("act/stock.writeoff", body, "u").catch(() => {});
    return ids.at(-1);
  };
  const first = await send({ qty: 3 });
  expect(await send({ qty: 3 })).toBe(first);
  expect(await send({ qty: 4 })).not.toBe(first);

  const lost = await send({ qty: 3 });
  online = true;
  expect(await send({ qty: 3 })).toBe(lost);
  // Ответ пришёл: такое же действие теперь новое.
  expect(await send({ qty: 3 })).not.toBe(lost);

  online = false;
  const old = await send({ qty: 3 });
  vi.advanceTimersByTime(6 * 60_000);
  expect(await send({ qty: 3 })).not.toBe(old);

  const picture = await send(new Blob(["а"]));
  expect(await send(new Blob(["б"]))).not.toBe(picture);
});
