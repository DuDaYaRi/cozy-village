-- cozy-village 2단계: 마을 시계·텃밭·도감·일일 상점
CREATE TABLE IF NOT EXISTS village_days (
  village TEXT PRIMARY KEY,
  day INTEGER NOT NULL DEFAULT 1,
  shop TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS crops (
  player TEXT NOT NULL,
  village TEXT NOT NULL,
  plot INTEGER NOT NULL,
  item TEXT NOT NULL,
  growth INTEGER NOT NULL DEFAULT 0,
  watered_day INTEGER NOT NULL DEFAULT 0,
  planted_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, plot)
);
CREATE INDEX IF NOT EXISTS idx_crops_village ON crops(village);

CREATE TABLE IF NOT EXISTS discovered (
  player TEXT NOT NULL,
  item TEXT NOT NULL,
  ts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, item)
);

CREATE TABLE IF NOT EXISTS collected_day (
  player TEXT NOT NULL,
  day INTEGER NOT NULL,
  spot TEXT NOT NULL,
  ts INTEGER NOT NULL,
  PRIMARY KEY (player, spot, day)
);
CREATE INDEX IF NOT EXISTS idx_collected_day ON collected_day(player, day);

CREATE TABLE IF NOT EXISTS gift_log (
  player TEXT NOT NULL,
  villager TEXT NOT NULL,
  day INTEGER NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, villager, day)
);

CREATE TABLE IF NOT EXISTS sleeps (
  village TEXT NOT NULL,
  day INTEGER NOT NULL,
  player TEXT NOT NULL,
  ts INTEGER NOT NULL,
  PRIMARY KEY (village, day, player)
);

-- 기존 마을은 1일차 봄에서 시작합니다. (집·가구·벨·호감도는 그대로)
INSERT OR IGNORE INTO village_days (village, day, shop, created_at)
SELECT code, 1, '{}', created_at FROM villages;

-- 지금 가진 것들은 이미 발견한 것으로 도감에 채워 둡니다.
INSERT OR IGNORE INTO discovered (player, item, ts)
SELECT player, item, 0 FROM inventory WHERE qty > 0;
