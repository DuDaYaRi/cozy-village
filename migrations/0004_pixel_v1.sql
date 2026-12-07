-- 포근한 마을 v6 (픽셀 도트 리빌드) — 구버전 데이터는 모두 버리고 새 스키마로 시작합니다.
DROP TABLE IF EXISTS crops;
DROP TABLE IF EXISTS farm_plots;
DROP TABLE IF EXISTS farm_buildings;
DROP TABLE IF EXISTS farm_props;
DROP TABLE IF EXISTS farm_animals;
DROP TABLE IF EXISTS furniture;
DROP TABLE IF EXISTS houses;
DROP TABLE IF EXISTS inventory;
DROP TABLE IF EXISTS affinity;
DROP TABLE IF EXISTS collected_day;
DROP TABLE IF EXISTS discovered;
DROP TABLE IF EXISTS gift_log;
DROP TABLE IF EXISTS sleeps;
DROP TABLE IF EXISTS village_days;
DROP TABLE IF EXISTS players;
DROP TABLE IF EXISTS villages;

CREATE TABLE villages (
  code       TEXT PRIMARY KEY,
  day        INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE players (
  id          TEXT PRIMARY KEY,
  village     TEXT NOT NULL,
  slot        INTEGER NOT NULL DEFAULT 0,
  name        TEXT NOT NULL,
  character   TEXT NOT NULL DEFAULT 'boy',
  shirt       TEXT NOT NULL DEFAULT 'blue',
  coins       INTEGER NOT NULL DEFAULT 0,
  stamina     INTEGER NOT NULL DEFAULT 100,
  token       TEXT NOT NULL,
  x           REAL NOT NULL DEFAULT 0,
  y           REAL NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

CREATE TABLE plots (
  village     TEXT NOT NULL,
  gx          INTEGER NOT NULL,
  gy          INTEGER NOT NULL,
  item        TEXT,
  growth      INTEGER NOT NULL DEFAULT 0,
  watered_day INTEGER NOT NULL DEFAULT 0,
  planted_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (village, gx, gy)
);

CREATE TABLE obstacles (
  village TEXT NOT NULL,
  gx      INTEGER NOT NULL,
  gy      INTEGER NOT NULL,
  kind    TEXT NOT NULL,
  PRIMARY KEY (village, gx, gy)
);

CREATE TABLE inventory (
  player TEXT NOT NULL,
  item   TEXT NOT NULL,
  qty    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, item)
);

CREATE TABLE shipments (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  village TEXT NOT NULL,
  player  TEXT NOT NULL,
  day     INTEGER NOT NULL,
  item    TEXT NOT NULL,
  qty     INTEGER NOT NULL,
  price   INTEGER NOT NULL
);

CREATE TABLE shipment_reports (
  player TEXT NOT NULL,
  day    INTEGER NOT NULL,
  total  INTEGER NOT NULL,
  detail TEXT NOT NULL,
  PRIMARY KEY (player, day)
);

CREATE TABLE sleeps (
  village TEXT NOT NULL,
  day     INTEGER NOT NULL,
  player  TEXT NOT NULL,
  ts      INTEGER NOT NULL,
  PRIMARY KEY (village, day, player)
);

CREATE INDEX idx_players_village ON players (village);
CREATE INDEX idx_shipments_village ON shipments (village, day);
CREATE INDEX idx_obstacles_village ON obstacles (village);
