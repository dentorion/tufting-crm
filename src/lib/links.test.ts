import { expect, test } from "vitest";
import type { Canvas, Rug } from "../../shared/types";
import { fromReport, inPeriod, links, readVisit, rugPlace } from "./links";

const rug = (x: Partial<Rug>) => ({ id: "r", listed: 0, home_on: null, canvas_id: null, ...x }) as Rug;

test("ссылка на ковёр ведёт туда, где он сейчас", () => {
  expect(rugPlace(rug({ stage: "ready" }))).toBe("#stock/ready/r");
  expect(rugPlace(rug({ stage: "ready", listed: 1 }))).toBe("#stock/listed/r");
  expect(rugPlace(rug({ stage: "sold" }))).toBe("#stock/sold/r");
  expect(rugPlace(rug({ stage: "gifted" }))).toBe("#stock/gifted/r");
  expect(rugPlace(rug({ stage: "scrapped", home_on: "2026-01-02" }))).toBe("#stock/writeoffs/r");
  const canvas = { id: "c", frame_id: "f", stage: "tufting" } as Canvas;
  expect(rugPlace(rug({ stage: "tufting" }), canvas)).toBe("#frame/f");
  expect(rugPlace(rug({ stage: "scrapped" }), { ...canvas, stage: "glued" })).toBe("#more/archive/c/r");
  expect(rugPlace(rug({ stage: "scrapped" }))).toBeUndefined();
});

test("период в адресе: из рапорта можно вернуться, с «Главной» только отбор", () => {
  const visit = (href: string) => readVisit(href.split("?")[1]);
  const sold = links.rugs("sold");
  expect(visit(inPeriod(sold, "2026-12"))).toEqual({ period: "2026-12" });
  expect(visit(fromReport(sold, "2026-12", "2026"))).toEqual({ period: "2026-12", back: links.report("2026") });
  expect(visit(inPeriod(sold, ""))).toBeUndefined();
  expect(visit(inPeriod(sold, "2026-13"))).toBeUndefined();
});
