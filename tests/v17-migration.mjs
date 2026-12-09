// 0006 마이그레이션이 운영 데이터(0001~0005 위에서 이미 놀던 마을)를 지우지 않는지 확인합니다.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const dir = new URL('../migrations/', import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const db = new DatabaseSync(':memory:');
let pass = 0, failN = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log(`  ✓ ${n}${i ? ' — ' + i : ''}`); } else { failN++; console.log(`  ✗ ${n}${i ? ' — ' + i : ''}`); } };

console.log('v17 마이그레이션');
for (const f of files.filter((f) => f < '0006')) db.exec(fs.readFileSync(new URL(f, dir), 'utf8'));
// 운영에서 놀던 마을 하나
db.exec(`INSERT INTO villages (code, day, created_at) VALUES ('LIVE1', 12, 1);
  INSERT INTO players (id, village, slot, name, character, shirt, coins, stamina, token, x, y, created_at) VALUES ('p_a','LIVE1',0,'유준','boy','blue',4321,77,'t',0,0,1);
  INSERT INTO players (id, village, slot, name, character, shirt, coins, stamina, token, x, y, created_at) VALUES ('p_b','LIVE1',1,'지은','girl','peach',999,50,'t',0,0,1);
  INSERT INTO plots (village, gx, gy, item, growth, watered_day, planted_day) VALUES ('LIVE1', 10, 20, 'corn', 4, 12, 8);
  INSERT INTO obstacles (village, gx, gy, kind) VALUES ('LIVE1', 5, 15, 'tree');
  INSERT INTO inventory (player, item, qty) VALUES ('p_a','wood',33);
  INSERT INTO tools (player, tool, level, updated) VALUES ('p_a','hoe',2,1);`);
const before = JSON.stringify([
  db.prepare('SELECT * FROM players ORDER BY id').all(), db.prepare('SELECT * FROM plots').all(),
  db.prepare('SELECT * FROM obstacles').all(), db.prepare('SELECT * FROM inventory').all(), db.prepare('SELECT * FROM tools').all(),
]);
const m6 = fs.readFileSync(new URL('0006_v17_village_life.sql', dir), 'utf8');
db.exec(m6);
db.exec(m6); // 두 번 적용해도 같아야 합니다
const after = JSON.stringify([
  db.prepare('SELECT * FROM players ORDER BY id').all(), db.prepare('SELECT * FROM plots').all(),
  db.prepare('SELECT * FROM obstacles').all(), db.prepare('SELECT * FROM inventory').all(), db.prepare('SELECT * FROM tools').all(),
]);
check('플레이어·밭·장애물·가방·도구 그대로', before === after);
const meta = db.prepare('SELECT * FROM village_meta').all();
check('기존 마을에 회관 진행 행 생성 (0단계)', meta.length === 1 && meta[0].village === 'LIVE1' && meta[0].hall_stage === 0);
check('두 번 적용해도 행이 늘지 않음 (멱등)', meta.length === 1);
for (const t of ['hall_progress', 'hall_log', 'friendship', 'requests', 'fishing', 'collection', 'jars']) {
  check(`새 테이블 ${t}`, !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").get(t));
}
console.log(`\n${pass}/${pass + failN} 통과`);
process.exit(failN ? 1 : 0);
