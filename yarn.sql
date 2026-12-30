-- Известная пряжа: базовый список «Ещё → Пряжа». Наличия не даёт, мотки появляются только из закупок.
-- Записывается один раз, пока пряжи в базе нет совсем, поэтому правки и удаления в приложении не возвращаются.
-- Номер цвета это текст: ноль впереди важен. Оттенок подобран по названию цвета, вес мотка уточняется при закупке.
INSERT OR IGNORE INTO brands (id, name)
SELECT column1, column2 FROM (VALUES
  ('bester','Bester'),
  ('red-heart','Red Heart'),
  ('yarnart','YarnArt'),
  ('madame-tricote-paris','Madame Tricote Paris')
) WHERE NOT EXISTS (SELECT 1 FROM yarns);

INSERT OR IGNORE INTO models (id, brand_id, name)
SELECT column1, column2, column3 FROM (VALUES
  ('bester-puchatek','bester','Puchatek'),
  ('red-heart-soft','red-heart','Soft'),
  ('yarnart-norway','yarnart','Norway'),
  ('yarnart-merino-bulky','yarnart','Merino Bulky'),
  ('madame-tricote-paris-tanja','madame-tricote-paris','Tanja')
) WHERE NOT EXISTS (SELECT 1 FROM yarns);

INSERT INTO yarns (id, brand, model, color, color_name, hex, skein_g, skein_m)
SELECT column1 || '-' || column4, column2, column3, column4, column5, column6, 100, 100 FROM (VALUES
  ('bester-puchatek','Bester','Puchatek','4','желтый яркий','#ffd91a'),
  ('bester-puchatek','Bester','Puchatek','42','розово-фиолетовый','#c264b5'),
  ('bester-puchatek','Bester','Puchatek','131','оранжевый','#f5811f'),
  ('bester-puchatek','Bester','Puchatek','70','темно-серый с отливом','#54565c'),
  ('bester-puchatek','Bester','Puchatek','76','черный','#1f1e21'),
  ('bester-puchatek','Bester','Puchatek','28','красный','#c8202f'),
  ('bester-puchatek','Bester','Puchatek','91','белый','#fbfbf8'),
  ('bester-puchatek','Bester','Puchatek','63','зеленый яркий','#35b04a'),
  ('red-heart-soft','Red Heart','Soft','08217','желтый яркий','#ffd91a'),
  ('yarnart-norway','YarnArt','Norway','217','коричневый очень темный','#3a261d'),
  ('yarnart-norway','YarnArt','Norway','30','черный','#1f1e21'),
  ('yarnart-norway','YarnArt','Norway','843','синий аквамарин','#1f8fa8'),
  ('yarnart-norway','YarnArt','Norway','64','синий с фиолетовым оттенком','#4348a0'),
  ('yarnart-norway','YarnArt','Norway','41','красный','#c8202f'),
  ('yarnart-norway','YarnArt','Norway','20','розовый яркий','#f0509a'),
  ('yarnart-norway','YarnArt','Norway','150','белый','#fbfbf8'),
  ('yarnart-norway','YarnArt','Norway','851','молочный','#f4ead6'),
  ('yarnart-norway','YarnArt','Norway','841','мятно-бирюзовый','#79d0bd'),
  ('yarnart-norway','YarnArt','Norway','3072','серый с голубым отливом','#9caab5'),
  ('yarnart-norway','YarnArt','Norway','248','зеленый','#2f8a4c'),
  ('yarnart-norway','YarnArt','Norway','223','фиолетовый','#74429a'),
  ('yarnart-norway','YarnArt','Norway','209','синий','#2456a8'),
  ('yarnart-norway','YarnArt','Norway','224','сине-голубой','#4488c8'),
  ('yarnart-norway','YarnArt','Norway','849','розовый оттенок','#eba4b6'),
  ('yarnart-norway','YarnArt','Norway','847','кирпичный (оранжевый)','#b8502e'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','215','голубой','#8cc3e6'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','217','розовый нежный','#f6c6d0'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','282','серый','#96979a'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','338','оливковый','#76783a'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','501','белый','#fbfbf8'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','511','бежевый','#d9c3a0'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','551','синий','#2456a8'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','556','фиолетовый насыщенный','#5c2590'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','565','лососевый','#f59a82'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','570','розовый приглушенный','#cc92a0'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','583','синий темный','#1c2c5a'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','585','черный','#1f1e21'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','586','желтый яркий','#ffd91a'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','590','бутылочный (зеленый)','#12493a'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','600','синий к голубому','#3d74b8'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','3017','розовый грязный','#b47f86'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','3024','бордовый винный','#691c30'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','3027','кирпичный (оранжевый)','#b8502e'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','3072','серый с голубым отливом','#9caab5'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','7003','молочный','#f4ead6'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','8041','малиновый яркий','#d61c5c'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','9561','фиолетовый светлый','#b79bd6'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','10094','винный (красный)','#8a1c33'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','11448','бирюзовый','#1fb0ad'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','033','серый с зеленым отливом','#8f9a8c'),
  ('yarnart-merino-bulky','YarnArt','Merino Bulky','098','зеленый','#2f8a4c'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','087','зеленый','#2f8a4c'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','042','розовый яркий','#f0509a'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','121','розовый бледный','#f7d6da'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','051','розовый темный','#b8396c'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','088','зеленый темный','#1d5a36'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','025','голубой яркий','#35a8e6'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','016','синий','#2456a8'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','000','белый','#fbfbf8'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','079','бежевый','#d9c3a0'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','099','бежевый темный','#b0926a'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','132','зеленый бледный','#b5d6a8'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','115','горчичный','#cc9a24'),
  ('madame-tricote-paris-tanja','Madame Tricote Paris','Tanja','144','красный яркий','#e8202a')
) WHERE NOT EXISTS (SELECT 1 FROM yarns);
