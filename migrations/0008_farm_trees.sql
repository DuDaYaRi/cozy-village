-- v20 1단계 — 농장 장식 나무 14그루를 벌목할 수 있는 장애물로 통일합니다.
--   예전에는 지도 장식물(objects)이라 똑같이 생겼는데도 베어지지 않았습니다.
--   좌표는 src/world.js 의 LEGACY_TREES 중 농장(x < 34) 14그루와 같습니다.
--   이미 그 자리에 다른 장애물이 있으면 건드리지 않습니다(INSERT OR IGNORE).
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind)
SELECT v.code, t.gx, t.gy, 'tree'
FROM villages AS v
JOIN (
  SELECT 21 AS gx, 4 AS gy
  UNION ALL SELECT 27, 5
  UNION ALL SELECT 32, 7
  UNION ALL SELECT 33, 3
  UNION ALL SELECT 33, 20
  UNION ALL SELECT 33, 30
  UNION ALL SELECT 4, 36
  UNION ALL SELECT 18, 36
  UNION ALL SELECT 25, 36
  UNION ALL SELECT 30, 36
  UNION ALL SELECT 8, 34
  UNION ALL SELECT 20, 33
  UNION ALL SELECT 24, 34
  UNION ALL SELECT 28, 34
) AS t;
