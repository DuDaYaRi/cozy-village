-- v22 검수용 임시 마을 정리 (2026-12-12) — 지도 확장 검증에 쓴 마을 5개만 삭제
-- 백업: projects/cozy-village/backups/cozy-village-pre-v22-20261212-1131.sql
-- 남겨 둔 마을(유준 님 플레이 이력): ZA5H2, C85NV, UH6J7, VAZTK, ZQNQ2, 7MKKK
DELETE FROM story_seen WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM story_part WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM story WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM hall_log WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM hall_progress WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM friendship WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM fishing WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM collection WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM requests WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM jars WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM rests WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM sleeps WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM shipments WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM shipment_reports WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM tools WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM skills WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM inventory WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM collected WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM diary WHERE player IN (SELECT id FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX'));
DELETE FROM plots WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM obstacles WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM village_meta WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM world_meta WHERE code IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM players WHERE village IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
DELETE FROM villages WHERE code IN ('3VGTT','XXBBM','ML5TB','9QM26','LUXVX');
