-- 포근한 마을 v17 — 농장/마을 분리 · 주민 호감도 · 의뢰 게시판 · 낚시 · 도감 · 절임통 · 마을 회관 5단계
-- 원칙(0005와 같음): 기존 운영 D1 데이터를 지우지 않습니다.
--   · DROP / DELETE 없음. 새 테이블만 CREATE TABLE IF NOT EXISTS 로 더합니다.
--   · 농장 좌표는 그대로라 plots · obstacles 는 손대지 않아도 됩니다.
--   · 여러 번 적용해도 결과가 같습니다(멱등).

-- 마을 단위 진행 (회관 단계 · 엔딩 날 · 산 절임통 수)
CREATE TABLE IF NOT EXISTS village_meta (
  village     TEXT PRIMARY KEY,
  hall_stage  INTEGER NOT NULL DEFAULT 0,   -- 0 ~ 5 (완료한 단계 수)
  ending_day  INTEGER NOT NULL DEFAULT 0,   -- 5단계를 마친 날 (0 = 아직)
  jars        INTEGER NOT NULL DEFAULT 0,   -- 마을에 놓인 절임통 수 (최대 4)
  updated     INTEGER NOT NULL DEFAULT 0
);

-- 회관 현재 단계에 모인 재료 · 동화 (item = 'coins' 이면 동화)
CREATE TABLE IF NOT EXISTS hall_progress (
  village TEXT    NOT NULL,
  stage   INTEGER NOT NULL,                 -- 1 ~ 5
  item    TEXT    NOT NULL,
  have    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (village, stage, item)
);

-- 회관 기부 장부 (누가 무엇을 냈는지 — 둘이 함께 채운 기록)
CREATE TABLE IF NOT EXISTS hall_log (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  village TEXT    NOT NULL,
  player  TEXT    NOT NULL,
  stage   INTEGER NOT NULL,
  item    TEXT    NOT NULL,
  qty     INTEGER NOT NULL,
  day     INTEGER NOT NULL DEFAULT 0,
  ts      INTEGER NOT NULL DEFAULT 0
);

-- 주민 호감도 (플레이어마다 따로)
CREATE TABLE IF NOT EXISTS friendship (
  player      TEXT    NOT NULL,
  villager    TEXT    NOT NULL,             -- dal | momo | bori
  points      INTEGER NOT NULL DEFAULT 0,   -- 하트 1개 = 20점, 최대 100
  talked_day  INTEGER NOT NULL DEFAULT 0,
  gifted_day  INTEGER NOT NULL DEFAULT 0,
  rewards     INTEGER NOT NULL DEFAULT 0,   -- 받은 하트 보상 비트(3하트=1 · 4하트=2 · 5하트=4)
  PRIMARY KEY (player, villager)
);

-- 의뢰 게시판 (마을 공용, 하루 3~4개)
CREATE TABLE IF NOT EXISTS requests (
  village TEXT    NOT NULL,
  day     INTEGER NOT NULL,
  slot    INTEGER NOT NULL,
  npc     TEXT    NOT NULL,
  item    TEXT    NOT NULL,
  qty     INTEGER NOT NULL,
  reward  INTEGER NOT NULL,
  line    INTEGER NOT NULL DEFAULT 0,
  done_by TEXT,
  PRIMARY KEY (village, day, slot)
);

-- 낚시 (하루 어획 수 · 지금 던져 둔 찌)
CREATE TABLE IF NOT EXISTS fishing (
  player   TEXT    NOT NULL,
  day      INTEGER NOT NULL,
  caught   INTEGER NOT NULL DEFAULT 0,
  pending  TEXT,
  cast_at  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, day)
);

-- 도감 (처음 얻은 날 · 누적 개수)
CREATE TABLE IF NOT EXISTS collection (
  player    TEXT    NOT NULL,
  item      TEXT    NOT NULL,
  first_day INTEGER NOT NULL DEFAULT 0,
  count     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, item)
);

-- 절임통 칸 (마을 공용 칸, 넣은 사람만 꺼낼 수 있음)
CREATE TABLE IF NOT EXISTS jars (
  village   TEXT    NOT NULL,
  slot      INTEGER NOT NULL,
  owner     TEXT,
  item      TEXT,
  ready_day INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (village, slot)
);

-- 이미 있는 마을에도 진행 행을 만들어 둡니다(값은 0부터).
INSERT OR IGNORE INTO village_meta (village, hall_stage, ending_day, jars, updated)
  SELECT code, 0, 0, 0, 0 FROM villages;

CREATE INDEX IF NOT EXISTS idx_hall_log_village ON hall_log (village);
CREATE INDEX IF NOT EXISTS idx_requests_village ON requests (village, day);
