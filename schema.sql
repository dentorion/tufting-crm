-- Деньги: гроши. Вес: граммы. Ткани: см². Клей: мл. Баллончик: сотые доли. Палочки и инструменты: штуки.
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE);

CREATE TABLE IF NOT EXISTS yarns (
  id TEXT PRIMARY KEY, brand TEXT NOT NULL, model TEXT NOT NULL, color TEXT NOT NULL, hex TEXT NOT NULL,
  skein_g INTEGER NOT NULL, skein_m INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('canvas','backing','glue','spray','stick','tool')), name TEXT NOT NULL
);

-- kinds: виды материалов через запятую. url пустой у офлайн-магазинов.
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'other',
  kinds TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY, bought_on TEXT NOT NULL, shop_id TEXT REFERENCES shops(id)
);

-- Товары закупки: либо пряжа, либо материал.
CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(id), yarn_id TEXT REFERENCES yarns(id),
  material_id TEXT REFERENCES materials(id), qty INTEGER NOT NULL, total INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS purchase_items_purchase ON purchase_items(purchase_id);

-- Физический размер рамы определяет списание полотна, рабочий — сколько места под ковры.
CREATE TABLE IF NOT EXISTS frames (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, width_cm INTEGER NOT NULL, length_cm INTEGER NOT NULL,
  work_w_cm INTEGER NOT NULL, work_l_cm INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0
);

-- Размеры скопированы с рамы в момент натяжки. torn = порвалось и списано вместе с коврами.
CREATE TABLE IF NOT EXISTS canvases (
  id TEXT PRIMARY KEY, frame_id TEXT NOT NULL REFERENCES frames(id), number INTEGER NOT NULL UNIQUE, stretched_on TEXT NOT NULL,
  width_cm INTEGER NOT NULL, length_cm INTEGER NOT NULL,
  work_w_cm INTEGER NOT NULL, work_l_cm INTEGER NOT NULL, stage TEXT NOT NULL CHECK (stage IN ('tufting','glued','cut','torn')),
  mockup TEXT -- имя файла макета в хранилище FILES
);

CREATE TABLE IF NOT EXISTS rugs (
  id TEXT PRIMARY KEY, canvas_id TEXT NOT NULL REFERENCES canvases(id), name TEXT NOT NULL,
  width_cm INTEGER NOT NULL, length_cm INTEGER NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('tufting','tufted','wait_shear','shearing','ready','sold','scrapped')),
  -- Ткань могут приклеить после стрижки, перед продажей или уже после неё. listed = выставлен на площадках.
  has_backing INTEGER NOT NULL DEFAULT 0, scrap_backing INTEGER NOT NULL DEFAULT 0,
  listed INTEGER NOT NULL DEFAULT 0, list_price INTEGER, sold_price INTEGER, sold_on TEXT
);

-- Каждый моток отдельно: на полке, в наборе ковра или закончился.
CREATE TABLE IF NOT EXISTS skeins (
  id TEXT PRIMARY KEY, yarn_id TEXT NOT NULL REFERENCES yarns(id), item_id TEXT REFERENCES purchase_items(id),
  full_g INTEGER NOT NULL, weight_g INTEGER NOT NULL CHECK (weight_g >= 0), cost INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('shelf','rug','used')), rug_id TEXT REFERENCES rugs(id)
);
CREATE INDEX IF NOT EXISTS skeins_state ON skeins(state);

CREATE TABLE IF NOT EXISTS yarn_usage (
  id TEXT PRIMARY KEY, skein_id TEXT NOT NULL REFERENCES skeins(id), rug_id TEXT NOT NULL REFERENCES rugs(id),
  grams INTEGER NOT NULL, cost INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS yarn_usage_rug ON yarn_usage(rug_id);

-- Остаток материала = сумма движений. Приход с плюсом (item_id = товар закупки), расход с минусом.
CREATE TABLE IF NOT EXISTS moves (
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES materials(id), qty INTEGER NOT NULL, cost INTEGER NOT NULL,
  canvas_id TEXT REFERENCES canvases(id), rug_id TEXT REFERENCES rugs(id), item_id TEXT REFERENCES purchase_items(id)
);
CREATE INDEX IF NOT EXISTS moves_material ON moves(material_id);

-- undo хранит, как вернуть всё назад. Номер seq заодно не даёт двум людям записать одновременно.
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL,
  data TEXT NOT NULL, undo TEXT, undone INTEGER NOT NULL DEFAULT 0
);
