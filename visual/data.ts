// Наполнение для проверки вида: много записей, длинные названия и большие суммы. Всё через настоящие действия.
import { act, app, d, env, get, user } from "../worker/testing";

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

/** Самая маленькая картинка PNG: одна точка. */
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const upload = () => ({ method: "POST", headers: { "x-user": user }, body: Buffer.from(DOT, "base64") });
const photograph = (rugId: string) => app.request(`/api/rugs/${rugId}/photo`, upload(), env);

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
  const head = { purchase_id: crypto.randomUUID(), comment: `${LONG}, большая скидка и бесплатная доставка` };
  await buy({ ...head, kind: "tool", service: true, total: 12_000 });
  s = await buy({ ...head, kind: "tool", name: "Ножницы", qty: 1, total: 9000 });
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
    ...{ color: "Тёплый сиреневый меланж", color_name: "сиреневый с отливом", qty: 2, total: 4200 },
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
  // Прибыль: две большие, убыток, у остальных расход неизвестен.
  for (const [i, own_cost] of [100_000, 200_000, 9_999_900].entries())
    s = await make("usage.save", { rug_id: rug(sheared[4 + i]).id, own_cost });

  await stretch(2, 1, ["Кот", LONG + " в раме"]);
  await stretch(3, 2, []);
  // Часть ковров с фото, остальные с кнопкой «Добавить фото».
  for (const name of [LONG, "Лиса", "Кот"]) await photograph(rug(name).id);
  const size = { width_cm: 80, length_cm: 80 };
  s = await make("rug.enter", { step: "gifted", name: "Без даты и размера", comment: "другу" });
  s = await make("rug.enter", { step: "gifted", name: "Очень длинное название подаренного ковра", ...size, date: d });
  s = await make("rug.enter", { step: "listed", name: `${LONG} дома`, has_backing: true, places: [] });
  s = await make("rug.unlist", { rug_id: rug(`${LONG} дома`).id });
  s = await make("rug.home", { rug_id: rug(`${LONG} дома`).id, date: d, comment: LONG });
  s = await make("rug.enter", { step: "listed", name: "Без цены", has_backing: false, places: [] });
  const usage = s.yarns.slice(0, 5).map((y: any) => ({ yarn_id: y.id, grams: 12_345 }));
  s = await make("usage.save", { rug_id: rug("Без цены").id, yarns: usage, backing: 6400, stick: 12, date: d });
  s = await make("usage.save", { rug_id: rug(`${LONG} дома`).id, own_cost: 1_234_500 });
  // У «Кота» целые мотки, один начатый и пряжа с самым длинным названием.
  const cat = rug("Кот").id,
    skeins = [...s.skeins.slice(0, 4), s.skeins.at(-1)],
    take = (list: any[]) => make("skein.take", { rug_id: cat, skein_ids: list.map((k) => k.id) });
  await take(skeins);
  await make("skein.back", { rug_id: cat, skeins: [{ skein_id: skeins[0].id, weight_g: 37 }] });
  s = await take(skeins.slice(0, 1));
  // И цвета с макета: одни похожи на пряжу, другой нет.
  const canvas_id = canvasOf(2);
  await app.request(`/api/canvases/${canvas_id}/mockup`, upload(), env);
  const colors = [
    { hex: "#1F1E21", share: 600 },
    { hex: "#C8202F", share: 300 },
    { hex: "#00FF00", share: 100 },
  ];
  s = await make("canvas.areas", {
    canvas_id,
    rugs: [{ rug_id: cat, name: "Кот", width_cm: 40, length_cm: 40, area_cm2: 1500, colors }],
  });

  const plan = (title: string, due: string) => make("production.add", { title, due, comment: LONG, lead_days: 30 });
  await plan("Премьера большого фильма, к которой нужен ковёр", "2026-12-24");
  await plan("День рождения", "2099-05");
  await plan("Ярмарка", new Date().toISOString().slice(0, d.length));

  s = await make("norms.save", { yarn: 12_500, canvas: 10_000, backing: 6400, glue: 1333, spray: 100, stick: 0 });

  for (const status of ["planned", "active", "finished", "cancelled"])
    s = await make("ad.add", {
      ...{ rug_id: rug(sheared.at(-1)!).id, platform_id: "allegro", type: "paid", status, date: d, cost: 1_234_500 },
      comment: LONG,
    });
  s = await make("ad.add", {
    rug_id: null,
    platform_id: null,
    days: 30,
    type: "print",
    status: "active",
    date: d,
    cost: 0,
  });
  s = await make("ad.add", {
    ...{ rug_id: rug("Кот").id, platform_id: "olx", type: "social" },
    status: "active",
    date: d,
    cost: 5000,
  });

  // «Заканчивается»: больше строк, чем показывает главная.
  for (const kind of ["backing", "glue", "spray"])
    s = await make("plan.add", { material_id: material(kind), min_qty: 9_000_000 });
  for (const y of [s.yarns.at(-1), ...yarns.slice(0, 3)]) s = await make("plan.add", { yarn_id: y.id, min_qty: 90 });
}
