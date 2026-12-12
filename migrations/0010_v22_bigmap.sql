-- v22 — 지도 확장(농장 36×46 → 52×58, 마을 34×46 → 52×58) · 광장 → 회관 직선 큰길
--
-- 원칙: **비파괴**. DROP · DELETE 없음. 백업 먼저.
--   wrangler d1 export cozy-village-db --remote --output=backups/cozy-village-pre-v22-$(date +%Y%m%d-%H%M).sql
--
-- 왜 좌표를 옮기지 않아도 되는가
--   · 농장·마을 모두 원점(0,0)을 그대로 두고 동·남쪽으로만 넓혔습니다.
--     → 운영 D1의 plots(gx,gy)·obstacles(gx,gy) 좌표가 한 칸도 어긋나지 않습니다.
--   · 마을에서 새로 생긴 물·건물 자리는 예전에 설 수 없던 칸(옛 마을 폭 x0~33 밖, 옛 강·절벽)이거나
--     아주 좁은 틈이라, 그 자리에 서 있던 플레이어는 접속할 때 클라이언트가 가까운 빈 칸으로 옮겨 줍니다
--     (public/js/map.js nearestFree — farm·village 두 지도 모두 같은 규칙).
--
-- 이 마이그레이션이 하는 일: 어느 마을이 v22 지도를 본 적이 있는지만 남깁니다.
--   앞으로 지도가 또 바뀔 때 "이 마을은 어느 배치에서 만들어졌는지"를 알 수 있게 하기 위해서입니다.
--   여러 번 실행해도 결과가 같습니다.

CREATE TABLE IF NOT EXISTS world_meta (
  code        TEXT PRIMARY KEY,
  map_version INTEGER NOT NULL DEFAULT 22,
  updated_at  INTEGER NOT NULL
);

INSERT OR IGNORE INTO world_meta (code, map_version, updated_at)
  SELECT code, 22, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM villages;
