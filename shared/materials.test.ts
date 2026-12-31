import { expect, test } from "vitest";
import { type Choice, materialFlows, perRug, yarnFlows } from "./materials";
import type { State } from "./types";

const yarn = (id: string, model: string) => ({ id, brand: "Фирма", model, color: id });
const item = (link: object, qty: number, total: number, more: object = {}) => ({
  yarn_id: null,
  material_id: null,
  skein_g: null,
  can_g: null,
  qty,
  total,
  ...more,
  ...link,
});
const off = (date: string, link: object, qty: number, cost: number, type = "stock.writeoff") => ({
  ...{ date, qty, cost, type, yarn_id: null, material_id: null, rug_id: null, canvas_id: null },
  ...link,
});
const rug = (id: string, canvas_id: string | null, finished_at: string | null, stage = "ready") => ({
  ...{ id, canvas_id, finished_at, stage, home_on: null, width_cm: 80, length_cm: 80, area_cm2: null },
});
const s = {
  yarns: [yarn("white", "Bulky"), yarn("black", "Bulky"), yarn("red", "Norway")],
  materials: ["canvas", "glue", "backing", "spray", "tool"].map((kind) => ({ id: kind, kind })),
  purchases: [
    {
      bought_on: "2026-01-01",
      items: [
        item({ yarn_id: "white" }, 3, 3_000, { skein_g: 100 }),
        item({ yarn_id: "black" }, 1, 2_000, { skein_g: 200 }),
        item({ yarn_id: "red" }, 1, 9_000, { skein_g: 100, off_stock: 1 }),
        item({ material_id: "glue" }, 2, 5_000, { can_g: 5_000 }),
        item({ material_id: "tool" }, 1, 700),
      ],
    },
    { bought_on: "2025-12-31", items: [item({ material_id: "glue" }, 1, 99, { can_g: 1 })] },
  ],
  writeoffs: [
    off("2026-02-01", { yarn_id: "white", rug_id: "a" }, 300, 3_000, "skein.back"),
    off("2026-02-01", { yarn_id: "black", rug_id: "b" }, 101, 1_010, "skein.back"),
    off("2026-02-02", { material_id: "backing", rug_id: "a" }, 6_400, 1_152, "rug.finish"),
    // Вручную: в расходе за период есть, а на ковёр не идёт.
    off("2026-02-03", { yarn_id: "white" }, 50, 500),
    off("2026-01-20", { material_id: "canvas", canvas_id: "c1" }, 20_000, 4_000, "canvas.stretch"),
    off("2026-01-20", { material_id: "canvas", canvas_id: "c2" }, 10_000, 2_000, "canvas.stretch"),
    // На второе полотно вес клея не записали.
    off("2026-01-25", { material_id: "glue", canvas_id: "c1" }, 1_300, 650, "canvas.glue"),
    off("2026-02-05", { material_id: "spray" }, 100, 1_800, "spray.empty"),
    off("2027-01-01", { material_id: "spray" }, 100, 1_800, "spray.empty"),
  ],
  // Половина первого полотна досталась испорченному ковру, половина второго ковру без пряжи.
  canvases: [
    { id: "c1", glue_cost: null, spray_cost: 1_800 },
    { id: "c2", glue_cost: null, spray_cost: null },
  ],
  rug_norms: [],
  rugs: [
    rug("a", "c1", "2026-02-02"),
    rug("b", "c2", "2026-02-02", "sold"),
    rug("без пряжи", "c2", "2026-02-02"),
    rug("внесли готовым", null, null),
    rug("испорчен", "c1", "2026-02-02", "scrapped"),
  ],
} as unknown as State;
const year = (y: string): Choice => ({ isIn: (day) => day.startsWith(y), dayOf: (w) => w.date! });

test("куплено и израсходовано по материалам: граммы, штуки и деньги только за период", () => {
  const flows = materialFlows(s, year("2026"));
  expect(flows.map((x) => [x.kind, x.bought, x.used])).toEqual([
    ["canvas", { units: 0, amount: 0, total: 0 }, { amount: 30_000, cost: 6_000 }],
    ["yarn", { units: 5, amount: 600, total: 14_000 }, { amount: 451, cost: 4_510 }],
    ["glue", { units: 2, amount: 10_000, total: 5_000 }, { amount: 1_300, cost: 650 }],
    ["spray", { units: 0, amount: 0, total: 0 }, { amount: 100, cost: 1_800 }],
    ["backing", { units: 0, amount: 0, total: 0 }, { amount: 6_400, cost: 1_152 }],
    ["tool", { units: 1, amount: 1, total: 700 }, { amount: 0, cost: 0 }],
  ]);
  expect(materialFlows(s, year("2024"))).toEqual([]);
});

test("пряжа по моделям: цвета вместе, в сумме столько же, сколько у всей пряжи", () => {
  expect(yarnFlows(s, year("2026")).map((x) => [x.yarn.model, x.bought.total, x.used.amount])).toEqual([
    ["Norway", 9_000, 0],
    ["Bulky", 5_000, 451],
  ]);
});

test("на ковёр: только законченные ковры с рамы, общее считается на полотно", () => {
  const finishedOn = (r: { finished_at: string | null }) => r.finished_at;
  expect(perRug(s, year("2026"), finishedOn)).toEqual({
    rugs: 2,
    canvases: 2,
    area: 6_400,
    onRug: [
      { kind: "canvas", amount: 7_500, cost: 1_500 },
      { kind: "yarn", amount: 201, cost: 2_005 },
      { kind: "glue", amount: 325, cost: 163 },
      { kind: "spray", amount: null, cost: 450 },
      { kind: "backing", amount: 3_200, cost: 576 },
    ],
    onCanvas: [
      { kind: "canvas", amount: 15_000, cost: 3_000 },
      { kind: "glue", amount: 1_300, cost: 650 },
      { kind: "spray", amount: 50, cost: 900 },
    ],
  });
  expect(perRug(s, year("2025"), finishedOn)).toBeNull();
});
