-- 포근한 마을 v12 — 도구 업그레이드 · 농사 스킬
-- 원칙: 기존 운영 D1 데이터를 절대 지우지 않습니다.
--   · DROP / DELETE 없음. 새 테이블만 CREATE TABLE IF NOT EXISTS 로 더합니다.
--   · 이미 있는 플레이어에게는 기본값 행을 INSERT OR IGNORE 로 채워 넣습니다.
--   · 여러 번 적용해도 결과가 같습니다(멱등).

CREATE TABLE IF NOT EXISTS tools (
  player  TEXT    NOT NULL,
  tool    TEXT    NOT NULL,          -- 'hoe' | 'water'
  level   INTEGER NOT NULL DEFAULT 0, -- 0 기본 · 1 구리 · 2 철 · 3 금
  updated INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, tool)
);

CREATE TABLE IF NOT EXISTS skills (
  player  TEXT    NOT NULL,
  skill   TEXT    NOT NULL,          -- 'farming'
  xp      INTEGER NOT NULL DEFAULT 0,
  level   INTEGER NOT NULL DEFAULT 0, -- 0 ~ 5 (표시는 Lv.1~Lv.5)
  updated INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player, skill)
);

-- 이미 살고 있는 두 사람에게도 기본 도구·스킬 행을 만들어 둡니다(값은 그대로 0).
INSERT OR IGNORE INTO tools (player, tool, level, updated)
  SELECT id, 'hoe', 0, 0 FROM players;
INSERT OR IGNORE INTO tools (player, tool, level, updated)
  SELECT id, 'water', 0, 0 FROM players;
INSERT OR IGNORE INTO skills (player, skill, xp, level, updated)
  SELECT id, 'farming', 0, 0, 0 FROM players;

CREATE INDEX IF NOT EXISTS idx_tools_player ON tools (player);
CREATE INDEX IF NOT EXISTS idx_skills_player ON skills (player);
