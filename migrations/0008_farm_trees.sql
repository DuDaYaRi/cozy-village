-- v20 1단계 — 농장 장식 나무 14그루를 벌목할 수 있는 장애물로 통일합니다.
--   예전에는 지도 장식물(objects)이라 똑같이 생겼는데도 베어지지 않았습니다.
--   좌표는 src/world.js 의 LEGACY_TREES 중 농장(x < 34) 14그루와 같습니다.
--   이미 그 자리에 다른 장애물이 있으면 건드리지 않습니다(INSERT OR IGNORE).
--   D1 은 compound SELECT 항 수에 제한이 있어 한 줄씩 넣습니다.
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 21, 4, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 27, 5, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 32, 7, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 33, 3, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 33, 20, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 33, 30, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 4, 36, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 18, 36, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 25, 36, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 30, 36, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 8, 34, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 20, 33, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 24, 34, 'tree' FROM villages;
INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT code, 28, 34, 'tree' FROM villages;
