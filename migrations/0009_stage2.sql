-- v20 2단계 — ① 벤치·분수 휴식 기록 ② 큰길 위에 서 있던 나무 4그루를 길 밖으로 이전
-- 적용 전 백업: wrangler d1 export cozy-village-db --remote --output=backup-pre-0009.sql
-- 두 번 실행해도 결과가 같습니다(두 번째에는 옮길 옛 행이 없음).

-- ① 하루 한 번 휴식 — 스팟(벤치·분수)마다 하루 한 번만 기록됩니다.
CREATE TABLE IF NOT EXISTS rests (
  player  TEXT NOT NULL,
  village TEXT NOT NULL,
  day     INTEGER NOT NULL,
  spot    TEXT NOT NULL,
  PRIMARY KEY (player, day, spot)
);
CREATE INDEX IF NOT EXISTS idx_rests_village_day ON rests (village, day);

-- ② 큰길(y=33,34) 나무 이전 — 0008 이 넣은 옛 자리에 나무가 아직 서 있을 때(플레이어가 베지 않았을 때)만
--    새 자리에 심고, 그다음 옛 자리를 지웁니다. 이미 벤 나무는 되살리지 않습니다.
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT village, 10, 38, 'tree' FROM obstacles WHERE gx = 8 AND gy = 34 AND kind = 'tree';
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT village, 14, 39, 'tree' FROM obstacles WHERE gx = 20 AND gy = 33 AND kind = 'tree';
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT village, 21, 38, 'tree' FROM obstacles WHERE gx = 24 AND gy = 34 AND kind = 'tree';
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT village, 28, 39, 'tree' FROM obstacles WHERE gx = 28 AND gy = 34 AND kind = 'tree';

DELETE FROM obstacles WHERE kind = 'tree' AND gy IN (33, 34);
