-- v23 임시 테스트 마을 정리 (2026-12-12)
-- 백업: projects/cozy-village/backups/cozy-village-pre-v23-20261212.sql
--
-- 삭제 대상 — 아래 4개는 **진행도가 전혀 없는 빈 마을**임을 2026-12-12 23:59 원격 D1에서 확인했습니다.
--   (밭 0 · 호감도 0 · 출하 0 · 회관 0 · 낚시 0 · 도감 0 · 스토리 0 · 절임통 0 · 휴식 0 · 동화 320(시작값) · 플레이어 1명)
--   ZA5H2 (12-08 07:26) · UH6J7 (12-09 11:48) · VAZTK (12-09 18:40) · 7MKKK (12-11 15:28)
--
-- 남겨 둔 마을 — 유준 님이 실제로 플레이한 기록이 있어 절대 건드리지 않습니다.
--   C85NV : 2일차 · 밭 8칸 · 주민 호감도 3명 · 물고기 2마리 · 회관 2단계 · 동화 525
--   ZQNQ2 : 주민 호감도 3명 · 물고기 1마리 · 도감 1종 · 채집 재료 보유
DELETE FROM story_seen WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM story_part WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM story WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM hall_log WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM hall_progress WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM friendship WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM fishing WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM collection WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM requests WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM jars WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM rests WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM sleeps WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM shipments WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM shipment_reports WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM tools WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM skills WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM inventory WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM collected WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM diary WHERE player IN (SELECT id FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK'));
DELETE FROM plots WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM obstacles WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM village_meta WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM world_meta WHERE code IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM players WHERE village IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
DELETE FROM villages WHERE code IN ('ZA5H2','UH6J7','VAZTK','7MKKK');
