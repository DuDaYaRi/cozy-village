-- 포근한 마을 v19 (제안서 v18 1차) — 스토리 이벤트 E1~E4 진행 저장
-- 원칙(0006 과 같음): 기존 표·데이터는 건드리지 않고, 작은 표 3개만 더합니다. ADDITIVE ONLY.
--   · 이벤트 내용(조건·일·보상·장면)은 src/world.js 의 STORY 데이터에 있습니다. 이벤트를 더해도 이 스키마는 그대로입니다.
--   · friendship.villager 에 들어가는 주민 id 는 이제 dal | momo | bori | kong 입니다(스키마 변경 없음).

-- 마을 단위 진행 (state: 1 진행 중 · 2 끝)
CREATE TABLE IF NOT EXISTS story (
  village   TEXT    NOT NULL,
  event     TEXT    NOT NULL,
  state     INTEGER NOT NULL DEFAULT 0,
  start_day INTEGER NOT NULL DEFAULT 0,
  done_day  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (village, event)
);

-- 일 A·B 를 누가 했는지 (기본키가 이중 처리를 막습니다)
CREATE TABLE IF NOT EXISTS story_part (
  village TEXT    NOT NULL,
  event   TEXT    NOT NULL,
  part    TEXT    NOT NULL,
  player  TEXT    NOT NULL,
  day     INTEGER NOT NULL,
  PRIMARY KEY (village, event, part)
);

-- 장면을 본 사람 (scene 'reward' 는 완료 보상을 받은 표시 — 사람마다 한 번)
CREATE TABLE IF NOT EXISTS story_seen (
  player TEXT    NOT NULL,
  event  TEXT    NOT NULL,
  scene  TEXT    NOT NULL,
  day    INTEGER NOT NULL,
  PRIMARY KEY (player, event, scene)
);
