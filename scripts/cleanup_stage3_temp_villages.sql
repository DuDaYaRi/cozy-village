-- 임시 마을 정리: 이름으로 명백한 테스트 마을 3개만 삭제 (2026-12-12)
-- 백업: downloads/cozy-village-v21-stage3/d1-backup-before-stage3-20261212.sql (전체 D1 export)
-- 남겨 둔 마을(유준 이름·애매): ZA5H2, C85NV, UH6J7, VAZTK, ZQNQ2, 7MKKK
DELETE FROM story_seen WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM story_part WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM story WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM hall_log WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM hall_progress WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM friendship WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM fishing WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM collection WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM requests WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM jars WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM rests WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM sleeps WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM shipments WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM shipment_reports WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM tools WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM skills WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM inventory WHERE player IN (SELECT id FROM players WHERE village IN ('EZEZN','QH9E7','S75QE'));
DELETE FROM plots WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM obstacles WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM village_meta WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM players WHERE village IN ('EZEZN','QH9E7','S75QE');
DELETE FROM villages WHERE code IN ('EZEZN','QH9E7','S75QE');
