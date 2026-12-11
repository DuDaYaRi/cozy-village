// 0009 마이그레이션 검증 — 운영 중인 마을의 큰길 나무만 옮기고, 이미 벤 나무는 되살리지 않으며, 다른 데이터는 그대로인지.
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const dir = new URL('../migrations/', import.meta.url);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const db = new DatabaseSync(':memory:');
let pass = 0, failN = 0;
const check = (n, c, i = '') => { if (c) { pass++; console.log(`  ✓ ${n}${i ? ' — ' + i : ''}`); } else { failN++; console.log(`  ✗ ${n}${i ? ' — ' + i : ''}`); } };

console.log('v20 2단계 마이그레이션 (0009)');
for (const f of files.filter((f) => f < '0009')) db.exec(fs.readFileSync(new URL(f, dir), 'utf8'));

// 0008 이 넣은 고정 나무 14그루 + 큰길 나무 4그루를 가진 운영 마을 두 개
const ROAD = [[8, 34], [20, 33], [24, 34], [28, 34]];
const FIXED = [[21, 4], [27, 5], [32, 7], [33, 3], [33, 20], [33, 30], [4, 36], [18, 36], [25, 36], [30, 36]];
db.exec(`INSERT INTO villages (code, day, created_at) VALUES ('LIVE1', 12, 1), ('LIVE2', 5, 1);
  INSERT INTO players (id, village, slot, name, character, shirt, coins, stamina, token, x, y, created_at)
    VALUES ('p_a','LIVE1',0,'유준','boy','blue',4321,77,'t',0,0,1), ('p_b','LIVE2',0,'지은','girl','peach',999,50,'t',0,0,1);
  INSERT INTO plots (village, gx, gy, item, growth, watered_day, planted_day) VALUES ('LIVE1', 10, 20, 'corn', 4, 12, 8);
  INSERT INTO inventory (player, item, qty) VALUES ('p_a','wood',33);
  INSERT INTO tools (player, tool, level, updated) VALUES ('p_a','hoe',2,1);`);
const addTree = db.prepare("INSERT INTO obstacles (village, gx, gy, kind) VALUES (?, ?, ?, 'tree')");
for (const v of ['LIVE1', 'LIVE2']) {
  for (const [gx, gy] of [...ROAD, ...FIXED]) addTree.run(v, gx, gy);
}
db.prepare("INSERT INTO obstacles (village, gx, gy, kind) VALUES ('LIVE1', 12, 24, 'stone')").run();
// LIVE1 은 (24,34) 나무를 이미 베었습니다.
db.prepare("DELETE FROM obstacles WHERE village = 'LIVE1' AND gx = 24 AND gy = 34").run();

const other = () => JSON.stringify([
  db.prepare('SELECT * FROM players ORDER BY id').all(), db.prepare('SELECT * FROM plots').all(),
  db.prepare('SELECT * FROM inventory').all(), db.prepare('SELECT * FROM tools').all(),
  db.prepare("SELECT village, gx, gy, kind FROM obstacles WHERE kind != 'tree' ORDER BY village, gx, gy").all(),
]);
const before = other();
const sql = fs.readFileSync(new URL('0009_stage2.sql', dir), 'utf8');
db.exec(sql);
db.exec(sql);   // 두 번 적용해도 같아야 합니다

const trees = (v) => db.prepare("SELECT gx, gy FROM obstacles WHERE village = ? AND kind = 'tree'").all(v).map((r) => `${r.gx},${r.gy}`);
const t1 = trees('LIVE1'), t2 = trees('LIVE2');
check('큰길(y 33·34)에는 나무가 없음', [...t1, ...t2].every((k) => !/,(33|34)$/.test(k)), [...t1, ...t2].join(' '));
check('LIVE1 — 벤 (24,34) 자리는 새 자리도 생기지 않음', !t1.includes('21,38') && I(t1, '10,38') && I(t1, '14,39') && I(t1, '28,39'), t1.join(' '));
check('LIVE2 — 네 그루 모두 새 자리로 이전', ['10,38', '14,39', '21,38', '28,39'].every((k) => t2.includes(k)), t2.join(' '));
check('LIVE1 나무 13그루(14-1)', t1.length === 13, String(t1.length));
check('LIVE2 나무 14그루', t2.length === 14, String(t2.length));
check('다른 테이블·다른 장애물은 그대로', other() === before);
check('rests 테이블 생성', !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = 'rests'").get());
check('rests 인덱스 생성', !!db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name = 'idx_rests_village_day'").get());
db.prepare("INSERT INTO rests (player, village, day, spot) VALUES ('p_a','LIVE1',12,'bench:9,18')").run();
let dup = false;
try { db.prepare("INSERT INTO rests (player, village, day, spot) VALUES ('p_a','LIVE1',12,'bench:9,18')").run(); } catch { dup = true; }
check('같은 날 같은 스팟은 한 번만 기록', dup);

function I(list, k) { return list.includes(k); }

console.log(`\n${pass}/${pass + failN} 통과`);
process.exit(failN ? 1 : 0);
