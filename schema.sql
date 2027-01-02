-- Деньги: гроши. Вес: граммы. Ткани: см². Клей-основа: граммы. Клей-спрей: сотые доли банки. Палочки и инструменты: штуки.
-- timezone: имя пояса, например Europe/Warsaw. Пусто = как на устройстве.
-- icon: силуэт на главной. Пусто = человек ещё не выбрал.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, timezone TEXT, icon TEXT CHECK (icon IN ('man','woman'))
);

-- В мастерской двое, у каждого своя иконка. Человека без иконки в выборе нет, он остаётся только автором старых записей.
INSERT INTO users (id, name, icon) SELECT value ->> 0, value ->> 1, value ->> 2
FROM json_each('[["denis","Денис","man"],["nastya","Настя","woman"]]') WHERE NOT EXISTS (SELECT 1 FROM users);

-- Списки из «Настроек». Удалённая площадка остаётся в базе: на неё ссылаются старые продажи.
CREATE TABLE IF NOT EXISTS platforms (id TEXT PRIMARY KEY, name TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO platforms (id, name) VALUES
  ('allegro','Allegro'), ('olx','OLX'), ('site','Сайт'), ('personal','Лично'), ('other','Другое');

-- Статусы ковра. system = основной этап, его id равен stage: на нём держится учёт, поэтому его можно только переименовать.
-- Остальные статусы уточняют свой этап.
CREATE TABLE IF NOT EXISTS statuses (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('tufting','tufted','wait_shear','shearing','ready','listed','sold','gifted')),
  system INTEGER NOT NULL DEFAULT 0, sort INTEGER NOT NULL DEFAULT 0 -- порядок своих статусов внутри этапа
);
INSERT OR IGNORE INTO statuses (id, name, stage, system) VALUES
  ('tufting','Набивается','tufting',1), ('tufted','Проклеен','tufted',1), ('wait_shear','Ждут стрижку','wait_shear',1),
  ('shearing','На стрижке','shearing',1), ('ready','Готовые','ready',1), ('listed','В продаже','listed',1),
  ('sold','Проданные','sold',1), ('gifted','Подаренные','gifted',1);

-- Справочник пряжи: подсказывает фирму и модель при закупке. Начальный список лежит в yarn.sql.
CREATE TABLE IF NOT EXISTS brands (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS models (id TEXT PRIMARY KEY, brand_id TEXT NOT NULL REFERENCES brands(id), name TEXT NOT NULL);

-- Известная пряжа, купленная и нет: наличие считается по skeins. Одна пряжа = фирма + модель + цвет, двух одинаковых
-- строк не бывает. color: номер с этикетки, color_name: цвет словами. removed: убрана из списка, но на неё ссылаются
-- закупки. skein_g и skein_m: моток из последней закупки, их подставляем в новую. Настоящий вес лежит у каждого мотка
-- в skeins.full_g.
CREATE TABLE IF NOT EXISTS yarns (
  id TEXT PRIMARY KEY, brand TEXT NOT NULL, model TEXT NOT NULL, color TEXT NOT NULL,
  color_name TEXT NOT NULL DEFAULT '', hex TEXT NOT NULL, skein_g INTEGER NOT NULL, skein_m INTEGER NOT NULL,
  removed INTEGER NOT NULL DEFAULT 0
);

-- service: не вещь, а обслуживание инструментов. Только деньги: на склад не приходит, в списках инструментов его нет. Такая строка одна.
CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('canvas','backing','glue','spray','stick','tool')), name TEXT NOT NULL,
  service INTEGER NOT NULL DEFAULT 0
);

-- kinds: виды материалов через запятую. url пустой у офлайн-магазинов. removed: убран из списка, но на него ссылаются закупки.
CREATE TABLE IF NOT EXISTS shops (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'other',
  kinds TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '', removed INTEGER NOT NULL DEFAULT 0
);

-- off_stock: закупка только для учёта цен, на склад из неё ничего не приходит.
CREATE TABLE IF NOT EXISTS purchases (
  id TEXT PRIMARY KEY, bought_on TEXT NOT NULL, shop_id TEXT REFERENCES shops(id), off_stock INTEGER NOT NULL DEFAULT 0,
  comment TEXT NOT NULL DEFAULT ''
);

-- Товары закупки: либо пряжа, либо материал. can_g: вес клея в одной банке без тары, тогда qty это число банок. skein_g: вес мотка пряжи.
CREATE TABLE IF NOT EXISTS purchase_items (
  id TEXT PRIMARY KEY, purchase_id TEXT NOT NULL REFERENCES purchases(id), yarn_id TEXT REFERENCES yarns(id),
  material_id TEXT REFERENCES materials(id), qty INTEGER NOT NULL, total INTEGER NOT NULL,
  can_g INTEGER, skein_g INTEGER
);
CREATE INDEX IF NOT EXISTS purchase_items_purchase ON purchase_items(purchase_id);

-- Физический размер рамы определяет списание полотна, рабочий — сколько места под ковры.
CREATE TABLE IF NOT EXISTS frames (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, width_cm INTEGER NOT NULL, length_cm INTEGER NOT NULL,
  work_w_cm INTEGER NOT NULL, work_l_cm INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0
);

-- Размеры скопированы с рамы в момент натяжки. glued = проклеено и снято с рамы. torn = порвалось и списано вместе с коврами.
CREATE TABLE IF NOT EXISTS canvases (
  id TEXT PRIMARY KEY, frame_id TEXT NOT NULL REFERENCES frames(id), number INTEGER NOT NULL UNIQUE, stretched_on TEXT NOT NULL,
  width_cm INTEGER NOT NULL, length_cm INTEGER NOT NULL,
  work_w_cm INTEGER NOT NULL, work_l_cm INTEGER NOT NULL, stage TEXT NOT NULL CHECK (stage IN ('tufting','glued','torn')),
  mockup TEXT, -- имя файла макета в хранилище FILES
  mockup_mirrored INTEGER, -- 1: при загрузке картинку отзеркалили, готовый ковёр выглядит наоборот. Пусто: загружали до этой отметки
  -- Стоимость по норме в грошах на день записи: клей, если вес не записали, и спрей. Закрепляются при снятии с рамы.
  glue_cost INTEGER, spray_cost INTEGER
);

CREATE TABLE IF NOT EXISTS rugs (
  id TEXT PRIMARY KEY,
  canvas_id TEXT REFERENCES canvases(id), -- пусто: ковёр внесли сразу на склад, без рамы и расхода
  name TEXT NOT NULL,
  width_cm INTEGER, length_cm INTEGER, -- пустыми бывают только у ковра без полотна, сразу оба
  -- tufted = набит и проклеен, но полотно ещё на раме.
  stage TEXT NOT NULL CHECK (stage IN ('tufting','tufted','wait_shear','shearing','ready','sold','gifted','scrapped')),
  -- Ткань могут приклеить после стрижки, перед продажей или уже после неё. listed = выставлен на площадках.
  has_backing INTEGER NOT NULL DEFAULT 0, scrap_backing INTEGER NOT NULL DEFAULT 0,
  backed_at TEXT, -- когда приклеили ткань
  listed INTEGER NOT NULL DEFAULT 0,
  list_price INTEGER, -- не используется, цены лежат в listings. Нужно, чтобы отменялись старые записи истории
  status_id TEXT REFERENCES statuses(id), -- свой статус внутри этапа
  gifted_on TEXT, gift_comment TEXT NOT NULL DEFAULT '', -- только у подаренного, дату могут и не помнить
  -- Ковёр оставили себе: этап scrapped и день, когда забрали. У испорченного дня нет.
  home_on TEXT, home_comment TEXT NOT NULL DEFAULT '',
  own_cost INTEGER, -- себестоимость по памяти, когда расход не известен. Тогда строк в rug_usage нет
  area_cm2 INTEGER, -- площадь по макету. Пусто: считаем по ширине и длине
  colors TEXT, -- цвета с макета и их доли в тысячных, JSON: [{"hex":"#C8202F","share":412}]. Пусто: по макету не считали
  spots TEXT, -- где ковёр на макете: [{"x":50000,"y":31000,"size":120000}], см. SpotMark. Пусто: неизвестно или макет заменили
  CHECK (canvas_id IS NULL OR width_cm IS NOT NULL), CHECK ((width_cm IS NULL) = (length_cm IS NULL))
);

-- Фото ковра, не больше одного. file: имя файла в хранилище FILES. Прежний файл при замене удаляется, поэтому отмены у этих действий нет.
CREATE TABLE IF NOT EXISTS rug_photos (rug_id TEXT PRIMARY KEY REFERENCES rugs(id), file TEXT NOT NULL);

-- На каких площадках и за сколько выставлен ковёр. После снятия с продажи и возврата строки остаются: подставляем их в следующий раз.
-- Площадку и цену могут не указать. Нет ни того, ни другого: строки нет.
CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY, rug_id TEXT NOT NULL REFERENCES rugs(id), platform_id TEXT REFERENCES platforms(id),
  price INTEGER
);
CREATE INDEX IF NOT EXISTS listings_rug ON listings(rug_id);

-- Каждая продажа отдельно: после возврата (returned_on) ковёр можно продать снова. Действующая продажа у ковра одна.
CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY, rug_id TEXT NOT NULL REFERENCES rugs(id), price INTEGER NOT NULL, sold_on TEXT NOT NULL,
  platform TEXT, fee INTEGER, shipping INTEGER, comment TEXT NOT NULL DEFAULT '',
  returned_on TEXT, return_comment TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS sales_active ON sales(rug_id) WHERE returned_on IS NULL;

-- Купленная реклама. rug_id пустой у общей рекламы и если ковра в приложении нет: не вносили или удалили. Тогда его название в rug_name.
-- platform_id пустой у рекламы без площадки, например у визиток. days: сколько дней показывают.
CREATE TABLE IF NOT EXISTS ads (
  id TEXT PRIMARY KEY, rug_id TEXT REFERENCES rugs(id), rug_name TEXT NOT NULL DEFAULT '',
  platform_id TEXT REFERENCES platforms(id),
  type TEXT NOT NULL CHECK (type IN ('boost','highlight','paid','social','print','other')),
  status TEXT NOT NULL CHECK (status IN ('planned','active','finished','cancelled')),
  date TEXT NOT NULL, days INTEGER CHECK (days > 0), cost INTEGER NOT NULL CHECK (cost >= 0), comment TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS ads_rug ON ads(rug_id);

-- Каждый моток отдельно: на полке, в наборе ковра или закончился.
CREATE TABLE IF NOT EXISTS skeins (
  id TEXT PRIMARY KEY, yarn_id TEXT NOT NULL REFERENCES yarns(id), item_id TEXT REFERENCES purchase_items(id),
  full_g INTEGER NOT NULL, weight_g INTEGER NOT NULL CHECK (weight_g >= 0), cost INTEGER NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('shelf','rug','used')), rug_id TEXT REFERENCES rugs(id)
);
CREATE INDEX IF NOT EXISTS skeins_state ON skeins(state);
CREATE INDEX IF NOT EXISTS skeins_rug ON skeins(rug_id);
CREATE INDEX IF NOT EXISTS skeins_item ON skeins(item_id);

-- Расход пряжи. rug_id пустой, если списали вручную. seq — событие, которым списали: там дата, автор и причина.
CREATE TABLE IF NOT EXISTS yarn_usage (
  id TEXT PRIMARY KEY, skein_id TEXT NOT NULL REFERENCES skeins(id), rug_id TEXT REFERENCES rugs(id),
  grams INTEGER NOT NULL, cost INTEGER NOT NULL, seq INTEGER REFERENCES events(seq)
);
CREATE INDEX IF NOT EXISTS yarn_usage_rug ON yarn_usage(rug_id);
CREATE INDEX IF NOT EXISTS yarn_usage_skein ON yarn_usage(skein_id);

-- Что ушло на готовый ковёр, без списания со склада: так записывают сделанное до приложения. Либо пряжа, либо материал.
-- qty: пряжа в граммах, ткань в см², палочки в штуках.
-- cost: стоимость в грошах по средней цене на день priced_on. Новые закупки её не меняют. Пусто: цены тогда не было.
CREATE TABLE IF NOT EXISTS rug_usage (
  id TEXT PRIMARY KEY, rug_id TEXT NOT NULL REFERENCES rugs(id), yarn_id TEXT REFERENCES yarns(id),
  kind TEXT CHECK (kind IN ('backing','stick')), qty INTEGER NOT NULL CHECK (qty > 0),
  cost INTEGER, priced_on TEXT,
  CHECK ((yarn_id IS NULL) <> (kind IS NULL))
);
CREATE INDEX IF NOT EXISTS rug_usage_rug ON rug_usage(rug_id);
CREATE INDEX IF NOT EXISTS rug_usage_yarn ON rug_usage(yarn_id);

-- Остаток материала = сумма движений. Приход с плюсом (item_id = товар закупки), расход с минусом (seq = событие, которым списали).
CREATE TABLE IF NOT EXISTS moves (
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES materials(id), qty INTEGER NOT NULL, cost INTEGER NOT NULL,
  canvas_id TEXT REFERENCES canvases(id), rug_id TEXT REFERENCES rugs(id), item_id TEXT REFERENCES purchase_items(id),
  seq INTEGER REFERENCES events(seq)
);
CREATE INDEX IF NOT EXISTS moves_material ON moves(material_id);
CREATE INDEX IF NOT EXISTS moves_canvas ON moves(canvas_id);
CREATE INDEX IF NOT EXISTS moves_rug ON moves(rug_id);

-- Банки клея-основы, каждая отдельно. item_id пустой у банки, которую нашли при пересчёте. Сумма left_g равна остатку клея в moves. tare_g: вес пустой банки, узнаём при первом взвешивании.
CREATE TABLE IF NOT EXISTS glue_cans (
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES materials(id), item_id TEXT REFERENCES purchase_items(id),
  full_g INTEGER NOT NULL, left_g INTEGER NOT NULL CHECK (left_g >= 0), tare_g INTEGER
);
CREATE INDEX IF NOT EXISTS glue_cans_item ON glue_cans(item_id);

-- План закупки: на складе min_qty или меньше — пора заказать. Пряжа в мотках, клей-основа в банках, остальное в единицах склада.
CREATE TABLE IF NOT EXISTS minimums (
  id TEXT PRIMARY KEY, yarn_id TEXT UNIQUE REFERENCES yarns(id), material_id TEXT UNIQUE REFERENCES materials(id),
  min_qty INTEGER NOT NULL, order_qty INTEGER, CHECK ((yarn_id IS NULL) <> (material_id IS NULL))
);

-- Примерный расход на один ковёр 80 × 80 см. id это вид материала, qty в единицах склада, пряжа и клей-основа в граммах. Нет строки: ещё не задано.
CREATE TABLE IF NOT EXISTS rug_norms (
  id TEXT PRIMARY KEY CHECK (id IN ('yarn','canvas','backing','glue','spray','stick')), qty INTEGER NOT NULL CHECK (qty >= 0)
);

-- Планируемое производство. due: дата «2027-05-15» или только месяц «2027-05». comment: какой ковёр сделать. lead_days: за сколько дней до срока начинать. done_on: когда сделали. yearly: повторять каждый год, due тогда ближайший срок.
CREATE TABLE IF NOT EXISTS production_plans (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, due TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '',
  lead_days INTEGER NOT NULL DEFAULT 30 CHECK (lead_days >= 0), done_on TEXT,
  yearly INTEGER NOT NULL DEFAULT 0
);

-- undo хранит, как вернуть всё назад. Номер seq заодно не даёт двум людям записать одновременно.
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY, at TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), type TEXT NOT NULL,
  data TEXT NOT NULL, undo TEXT, undone INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS events_type ON events(type);

-- Номера записанных запросов. Если ответ не дошёл и экран отправил то же ещё раз, второй раз не записываем.
CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY);
