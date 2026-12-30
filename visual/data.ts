// Наполнение для проверки вида: много записей, длинные названия и большие суммы. Всё через настоящие действия.
import { act, d, get } from "../worker/testing";

const MOCK_KINDS = [
  { kind: "canvas", name: "Полотно", qty: 1_000_000, total: 990_000 },
  { kind: "backing", name: "Антискользящая ткань с точками, тёмно-серая", qty: 200_000, total: 120_000 },
  { kind: "glue", name: "Латексный клей", qty: 1, can_g: 5000, total: 11_800 },
  { kind: "spray", name: "Клей-спрей для ткани", qty: 200, total: 5780 },
  { kind: "tool", name: "Пистолет", qty: 100, total: 48_900 },
];
const LONG = "Большой овальный ковёр в детскую с мишкой и звёздами";

/** Делает действие и возвращает новое состояние. Отказ сервера здесь ошибка теста. */
async function make(type: string, body: object) {
  const s = await act(type, body);
  if (s.error) throw new Error(`${type}: ${s.error} ${JSON.stringify(body)}`);
  return s;
}
const buy = (item: object) => make("item.add", { purchase_id: crypto.randomUUID(), date: d, ...item });
const addFrame = (name: string) =>
  make("frame.add", { name, width_cm: 200, length_cm: 200, work_w_cm: 180, work_l_cm: 180 });

export const oneFrame = () => addFrame("Рама 1");

/** Рам станет пять, на трёх из них полотно. Ковры есть на каждом этапе. */
export async function fill() {
  let s = await get();
  if (s.rugs.length) return;
  if (!s.frames.length) await oneFrame();
  s = await make("frame.add", {
    ...{ width_cm: 200, length_cm: 150, work_w_cm: 180, work_l_cm: 130 },
    name: "Большая передвижная рама у окна в мастерской",
  });
  for (const name of ["Рама 3", "Рама 4", "Рама 5"]) s = await addFrame(name);
  for (const item of MOCK_KINDS) s = await buy(item);
  const yarns = s.yarns.filter((_: unknown, i: number) => i % 3 === 0);
  // Разные месяцы и цены: из них складывается диаграмма цен.
  for (const [i, y] of yarns.entries())
    s = await buy({
      date: `2026-${String((i % 12) + 1).padStart(2, "0")}-15`,
      kind: "yarn",
      yarn_id: y.id,
      skein_g: 100,
      qty: (i % 6) + 1,
      total: (1190 + i * 20) * ((i % 6) + 1),
    });
  s = await buy({
    ...{ kind: "yarn", brand: "Himalaya", model: "Everyday Super Bulky", hex: "#7b5a9c", skein_g: 100, skein_m: 60 },
    ...{ color: "Тёплый сиреневый меланж", color_name: "сиреневый с отливом", qty: 1, total: 2100 },
  });

  const material = (kind: string) => s.materials.find((m: any) => m.kind === kind).id,
    canvasOf = (number: number) => s.canvases.find((c: any) => c.number === number).id,
    rug = (name: string) => s.rugs.find((r: any) => r.name === name);
  const stretch = async (number: number, frame: number, names: string[]) => {
    s = await make("canvas.stretch", {
      frame_id: s.frames[frame].id,
      number,
      date: d,
      material_id: material("canvas"),
    });
    for (const name of names)
      s = await make("rug.add", { canvas_id: canvasOf(number), name, width_cm: 40, length_cm: 40 });
  };
  const sheared = ["Ждёт", LONG, "Готовый", "Лиса", ...Array.from({ length: 7 }, (_, i) => `${LONG} ${i + 1}`)];
  await stretch(1, 0, sheared);
  s = await make("canvas.unframe", { canvas_id: canvasOf(1), no_weight: true });
  for (const name of sheared.slice(1)) s = await make("rug.shear", { rug_id: rug(name).id });
  for (const name of sheared.slice(2)) s = await make("rug.finish", { rug_id: rug(name).id, has_backing: false });
  const places = s.platforms.map((p: any, i: number) => ({ platform_id: p.id, price: 129_900 + i * 1000 }));
  s = await make("rug.list", { rug_id: rug("Лиса").id, places });
  for (const name of sheared.slice(4))
    s = await make("rug.sell", { rug_id: rug(name).id, has_backing: false, price: 1_234_500, date: d });

  await stretch(2, 1, ["Кот", LONG + " в раме"]);
  await stretch(3, 2, []);
  s = await make("skein.take", { rug_id: rug("Кот").id, skein_ids: s.skeins.slice(0, 4).map((k: any) => k.id) });

  // «Заканчивается»: больше строк, чем показывает главная.
  for (const kind of ["backing", "glue", "spray"])
    s = await make("plan.add", { material_id: material(kind), min_qty: 9_000_000 });
  for (const y of [s.yarns.at(-1), ...yarns.slice(0, 3)]) s = await make("plan.add", { yarn_id: y.id, min_qty: 90 });
}
