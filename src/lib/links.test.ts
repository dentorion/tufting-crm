import { expect, test } from "vitest";
import type { RugStage } from "../../shared/domain";
import type { State } from "../../shared/types";
import { links, purchaseKind, RUG_VIEWS, stockPlace } from "./links";
import { BUY_KINDS, rugsAt, STOCK_KINDS } from "./stock";

const after = (href: string) => href.split("/")[1];

test("ссылка на материал или этап открывает на складе именно его", () => {
  for (const kind of STOCK_KINDS)
    expect(stockPlace(after(links.materials(kind)))).toMatchObject({ tab: "materials", kind });
  for (const view of RUG_VIEWS) expect(stockPlace(after(links.rugs(view)))).toMatchObject({ tab: "rugs", view });
  expect(stockPlace(after(links.plan)).tab).toBe("plan");
});

test("ссылка на закупки открывает свой вид", () => {
  for (const kind of BUY_KINDS) expect(purchaseKind(after(links.purchases(kind)))).toBe(kind);
});

test("без уточнения и по незнакомому адресу разделы открываются как из меню", () => {
  for (const name of [undefined, "", "tufting", "toString"]) {
    expect(stockPlace(name)).toEqual({ tab: "materials", kind: "yarn", view: "wait_shear" });
    expect(purchaseKind(name)).toBeUndefined();
  }
});

test("каждый ковёр после рамы ровно в одном списке, выставленный на продажу уже не среди готовых", () => {
  const rug = (id: string, stage: RugStage, listed = 0) => ({ id, stage, listed });
  const s = {
    rugs: [
      rug("набивается", "tufting"),
      rug("набит", "tufted"),
      rug("ждёт", "wait_shear"),
      rug("готов", "ready"),
      rug("продаётся", "ready", 1),
      rug("продан", "sold", 1),
      rug("испорчен", "scrapped"),
    ],
  } as unknown as State;
  expect(RUG_VIEWS.map((view) => rugsAt(s, view).map((r) => r.id))).toEqual([
    ["ждёт"],
    [],
    ["готов"],
    ["продаётся"],
    ["продан"],
  ]);
  expect(rugsAt(s, "tufting", "tufted")).toHaveLength(2);
});
