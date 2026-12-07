-- cozy-village v5: 내 농장(마당) — 자유 농사·건물·동물·꾸미기
-- 기존 마을·집·가구·벨·도감 데이터는 그대로 두고 새 표만 더합니다.

-- 갈아 놓은 밭 한 칸 (경작지 8×5 안의 좌표)
CREATE TABLE IF NOT EXISTS farm_plots (
  player TEXT NOT NULL,
  village TEXT NOT NULL,
  gx INTEGER NOT NULL,
  gy INTEGER NOT NULL,
  tilled_day INTEGER NOT NULL DEFAULT 0,
  watered_day INTEGER NOT NULL DEFAULT 0,
  item TEXT,
  growth INTEGER NOT NULL DEFAULT 0,
  planted_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, gx, gy)
);
CREATE INDEX IF NOT EXISTS idx_farm_plots_village ON farm_plots(village);

-- 마당에 세운 건물 (닭장·창고)
CREATE TABLE IF NOT EXISTS farm_buildings (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  rot INTEGER NOT NULL DEFAULT 0,
  built_day INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_farm_buildings_owner ON farm_buildings(owner);

-- 마당에 놓은 야외 소품
CREATE TABLE IF NOT EXISTS farm_props (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  owner TEXT NOT NULL,
  item TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  rot INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_farm_props_owner ON farm_props(owner);

-- 기르는 동물 (닭)
CREATE TABLE IF NOT EXISTS farm_animals (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  owner TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'hen',
  name TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  points INTEGER NOT NULL DEFAULT 0,
  fed_day INTEGER NOT NULL DEFAULT 0,
  petted_day INTEGER NOT NULL DEFAULT 0,
  egg_day INTEGER NOT NULL DEFAULT 0,
  egg_kind TEXT NOT NULL DEFAULT 'p-egg',
  egg_x REAL NOT NULL DEFAULT 0,
  egg_y REAL NOT NULL DEFAULT 0,
  adopted_day INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_farm_animals_owner ON farm_animals(owner);
