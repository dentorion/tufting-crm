import { expect, test } from "vitest";
import type { WriteOff } from "../../shared/types";
import { causeText } from "./writeoffs";

test("ткань приклеили при продаже: причина списания словами, а не служебным именем", () => {
  expect(causeText({ type: "rug.sell", reason: null, canvas_id: null } as WriteOff)).toBe("Приклейка ткани");
});
