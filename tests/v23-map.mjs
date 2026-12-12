// v23 — 빈 구역 생활 공간 검증: 낚시 데크 · 모닥불/돗자리/꽃밭 · 과수원 · 짐마당 · 바람자리
// 서버 없이 도는 단위 테스트입니다.  실행: node tests/v23-map.mjs
import fs from 'node:fs';
import {
  VILLAGE_MAP_W, MAP_H, ROAD_ROWS, PLAZA, RIVER,
  VILLAGE_GROUND, VILLAGE_OBJECTS, OBJECTS, VILLAGERS,
  REST_GAIN, REST_ANCHOR, TILE,
} from '../src/world.js';

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`✔ ${name}`); }
  else { fail++; console.log(`✘ ${name}${detail ? ' — ' + detail : ''}`); }
}

const vg = (x, y) => (y < 0 || y >= MAP_H || x < 0 || x >= VILLAGE_MAP_W ? '#' : VILLAGE_GROUND[y][x]);

// 클라이언트(map.js buildMapCollision)와 같은 규칙
function solidSet(objects) {
  const s = new Set();
  const k = (x, y) => x + ',' + y;
  for (const o of objects) {
    if (['house', 'shop', 'npc-house', 'hall'].includes(o.type)) {
      for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) s.add(k(x, y));
    } else if (o.type === 'board') {
      for (let x = o.x; x < o.x + (o.w || 2); x++) s.add(k(x, o.y));
    } else if (o.type === 'bench' || o.type === 'campfire') {
      s.add(k(o.x, o.y)); s.add(k(o.x + 1, o.y));
    } else if (o.type === 'fountain') {
      for (let x = o.x; x < o.x + 3; x++) for (let y = o.y; y < o.y + 3; y++) s.add(k(x, y));
    } else if (o.type === 'stall') {
      for (let x = o.x; x < o.x + 2; x++) for (let y = o.y; y < o.y + 2; y++) s.add(k(x, y));
    } else if (o.type === 'picnic') {
      // 밟고 지나갈 수 있음
    } else s.add(k(o.x, o.y));
  }
  return s;
}
const solid = solidSet(VILLAGE_OBJECTS);
const walk = (x, y) => !['#', '~', 'w'].includes(vg(x, y)) && !solid.has(x + ',' + y);

function reachable(sx, sy) {
  const seen = new Set([sx + ',' + sy]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= VILLAGE_MAP_W || ny >= MAP_H) continue;
      const k = nx + ',' + ny;
      if (seen.has(k) || !walk(nx, ny)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return seen;
}

const from = reachable(3, ROAD_ROWS[0]);
const reach = (x, y) => walk(x, y) && from.has(x + ',' + y);

// ── 1. 낚시 데크 ───────────────────────────────────────────
for (let y = 28; y <= 29; y++) for (let x = 34; x <= 36; x++) {
  check(`데크 널판(${x},${y})은 걸을 수 있는 B`, vg(x, y) === 'B' && walk(x, y), vg(x, y));
}
check('데크는 동쪽 둑길(x37)과 이어짐', vg(37, 28) === ':' && vg(37, 29) === ':' && walk(37, 28));
check('데크 서쪽에 물이 한 줄 남아 있음(x33)', vg(33, 28) === '~' && vg(33, 29) === '~');
check('데크가 서쪽 둑과 이어지지 않음(강을 건너는 지름길 없음)', !walk(32, 28) && !walk(33, 28));

// 화면(interact.js waterAhead)과 같은 계산 — 바라보는 쪽 1~3칸
function floatFrom(gx, gy, dir) {
  const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[dir];
  for (let i = 1; i <= 3; i++) {
    const x = gx + d[0] * i, y = gy + d[1] * i;
    const c = vg(x, y);
    if (c === '~') return { gx: x + d[0], gy: y + d[1] };
    if (c !== 's' && c !== 'B' && c !== ':' && c !== '*' && i === 1) return null;
  }
  return null;
}
for (const [x, y] of [[34, 28], [34, 29], [35, 28], [35, 29], [36, 28], [36, 29]]) {
  const f = floatFrom(x, y, 'left');
  check(`데크(${x},${y}) 왼쪽으로 찌가 물에 떨어짐`, !!f && vg(f.gx, f.gy) === '~', f ? `${f.gx},${f.gy}:${vg(f.gx, f.gy)}` : 'null');
}
for (const [x, y] of [[34, 29], [35, 29]]) {
  const f = floatFrom(x, y, 'up');
  check(`데크(${x},${y}) 위쪽으로 찌가 물에 떨어짐`, !!f && vg(f.gx, f.gy) === '~', f ? `${f.gx},${f.gy}:${vg(f.gx, f.gy)}` : 'null');
}

// ── 2. 남쪽 들판 — 모닥불 마당 · 돗자리 · 꽃밭 ──────────────
const camp = VILLAGE_OBJECTS.find((o) => o.type === 'campfire');
check('모닥불이 남쪽 들판 마당 가운데(19,50)', !!camp && camp.x === 19 && camp.y === 50, camp ? `${camp.x},${camp.y}` : '없음');
for (const [x, y] of [[19, 49], [19, 51], [18, 50], [20, 51]]) {
  check(`모닥불 옆(${x},${y})에서 쉴 수 있음`, reach(x, y));
}
const picnic = VILLAGE_OBJECTS.find((o) => o.type === 'picnic');
check('돗자리 크기 3×2', !!picnic && picnic.w === 3 && picnic.h === 2);
check('돗자리는 밟고 지나갈 수 있음', [8, 9, 10].every((x) => [50, 51].every((y) => walk(x, y))), `${vg(9, 50)}`);
check('돗자리 자리로 걸어갈 수 있음', reach(9, 50) && reach(9, 51));
let flower = 0;
for (let y = 0; y < MAP_H; y++) for (let x = 0; x < VILLAGE_MAP_W; x++) if (vg(x, y) === '*') flower++;
check('꽃밭 타일이 20칸 이상', flower >= 20, `${flower}칸`);
check('꽃밭은 걸을 수 있고 지도 사방과 이어짐', [[9, 47], [9, 53], [6, 48], [11, 54]].every(([x, y]) => reach(x, y)));
check('마을 입구 → 남쪽 들판 마당까지 걸어서 닿음', reach(18, 50) && reach(20, 51) && reach(16, 49) && reach(22, 52) && reach(15, 50));

// ── 3. 과수원 ──────────────────────────────────────────────
const trees = VILLAGE_OBJECTS.filter((o) => o.type === 'fruit-tree');
check('과일나무 4그루', trees.length === 4, `${trees.length}그루`);
check('과일나무가 강 동쪽 남부(x38~44, y47~53)에 있음',
  trees.every((t) => t.x >= 38 && t.x <= 44 && t.y >= 46 && t.y <= 54));
check('과수원 한가운데(41,50)는 비어 있음', !solid.has('41,50') && walk(41, 50));
check('과수원 진입로(41,45)로 걸어 들어감', reach(41, 45) && reach(41, 46) && reach(41, 50));
check('과수원 나무 사이 통로가 이어짐', reach(41, 48) && reach(41, 52) && reach(45, 49) && reach(37, 49));

// ── 4. 짐마당 · 바람자리 ───────────────────────────────────
check('잡화점 앞길 → 큰길 세로 통로(7,29) 걸을 수 있음', vg(7, 29) === ':' && reach(7, 29) && reach(7, 32));
const crates = VILLAGE_OBJECTS.filter((o) => o.type === 'crate');
const barrels = VILLAGE_OBJECTS.filter((o) => o.type === 'barrel');
check('나무 상자·통이 놓임', crates.length >= 3 && barrels.length >= 2, `상자 ${crates.length} · 통 ${barrels.length}`);
check('짐마당 통로가 상자에 막히지 않음', [[6, 27], [8, 27], [6, 31], [8, 31]].every(([x, y]) => reach(x, y)));
check('동북 바람자리까지 걸어서 닿음', reach(39, 7) && reach(42, 5) && reach(37, 7) && reach(38, 5));
check('바람자리 앞 강변 길이 이어짐', reach(37, 2) && reach(37, 6) && reach(37, 12));

// ── 5. 오브젝트 위생 ───────────────────────────────────────
const bad = VILLAGE_OBJECTS.filter((o) => ['~', '#', 'w'].includes(vg(o.x, o.y)));
check('장식물이 물·절벽 위에 없음', bad.length === 0, bad.map((o) => `${o.type}@${o.x},${o.y}`).join(' '));
const seen = new Map();
const dup = [];
for (const o of VILLAGE_OBJECTS) {
  const w = o.w || 1, h = o.h || 1;
  for (let y = o.y; y < o.y + h; y++) for (let x = o.x; x < o.x + w; x++) {
    const k = x + ',' + y;
    if (seen.has(k)) dup.push(`${k}:${seen.get(k)}+${o.type}`);
    seen.set(k, o.type);
  }
}
check('같은 칸에 두 오브젝트가 겹치지 않음', dup.length === 0, dup.slice(0, 6).join(' '));
const nul = VILLAGE_OBJECTS.filter((o) => typeof o.x !== 'number' || typeof o.y !== 'number');
check('모든 오브젝트에 좌표가 있음', nul.length === 0);

// 고립된 땅이 생기지 않았는지 — 걸을 수 있는 칸은 모두 입구에서 닿아야 함
const orphans = [];
for (let y = 2; y < MAP_H - 2; y++) {
  for (let x = 2; x < VILLAGE_MAP_W - 2; x++) {
    if (walk(x, y) && !from.has(x + ',' + y)) orphans.push(`${x},${y}`);
  }
}
check('걸을 수 있는 땅이 모두 마을 입구와 이어짐', orphans.length === 0, orphans.slice(0, 8).join(' '));

// ── 6. 휴식 자리 ───────────────────────────────────────────
const spots = VILLAGE_OBJECTS.filter((o) => REST_GAIN[o.type]);
const kinds = new Set(spots.map((o) => o.type));
check('휴식 자리에 모닥불·돗자리가 포함됨', kinds.has('campfire') && kinds.has('picnic'), [...kinds].join(','));
check('휴식 자리가 8곳 이상', spots.length >= 8, `${spots.length}곳`);
for (const o of spots) {
  const [ax, ay] = REST_ANCHOR[o.type] || [8, 8];
  const cx = o.x * TILE + ax, cy = o.y * TILE + ay;
  const gx = Math.floor(cx / TILE), gy = Math.floor(cy / TILE);
  // 중심 48px 안에 설 수 있는 칸이 있는지(서버 판정과 같은 반경)
  let ok = false;
  for (let y = gy - 3; y <= gy + 3 && !ok; y++) {
    for (let x = gx - 3; x <= gx + 3 && !ok; x++) {
      if (!walk(x, y)) continue;
      const px = x * TILE + 8, py = y * TILE + 12;
      if (Math.hypot(cx - px, cy - py) <= 48) ok = true;
    }
  }
  check(`${o.type}(${o.x},${o.y}) 중심 48px 안에 설 수 있는 칸 있음`, ok, `중심 ${cx},${cy}`);
}
check('모닥불 회복량이 벤치보다 큼', REST_GAIN.campfire > REST_GAIN.bench, `${REST_GAIN.campfire} vs ${REST_GAIN.bench}`);

// ── 7. 주민 새 자리 ────────────────────────────────────────
for (const [id, name] of [['momo', 'deck'], ['bori', 'orchard']]) {
  const sp = VILLAGERS[id].spots[name];
  check(`${VILLAGERS[id].name}의 새 자리 ${name}(${sp.x},${sp.y}) 걸을 수 있고 닿음`, reach(sp.x, sp.y));
  check(`${VILLAGERS[id].name} 일과에 ${name} 자리가 들어감`,
    VILLAGERS[id].schedule.some((e) => e.spot === name));
}
check('모모가 저녁에 낚시 데크로 감', VILLAGERS.momo.schedule.some((e) => e.spot === 'deck' && e.from >= 1080 && e.to <= 1320));
check('보리가 오후에 과수원으로 감', VILLAGERS.bori.schedule.some((e) => e.spot === 'orchard' && e.from >= 900 && e.to <= 1260));
check('모모 데크 자리가 데크 널판 위', vg(VILLAGERS.momo.spots.deck.x, VILLAGERS.momo.spots.deck.y) === 'B');

// ── 8. 그림 파일 ───────────────────────────────────────────
const need = { campfire: 'campfire', 'fruit-tree': 'fruit_tree', crate: 'crate', barrel: 'barrel', picnic: 'picnic' };
for (const [type, file] of Object.entries(need)) {
  const p = new URL(`../public/assets/world/objs/${file}.png`, import.meta.url).pathname;
  check(`${type} 그림(${file}.png) 있음`, fs.existsSync(p) && fs.statSync(p).size > 200, p);
}

// ── 9. 기존 데이터 보존 (농장 쪽은 손대지 않음) ─────────────
check('농장 지도 오브젝트는 v22 그대로(13개)', OBJECTS.length === 13, `${OBJECTS.length}개`);
check('광장·회관·상점 좌표 불변', PLAZA.x1 === 12 && PLAZA.y1 === 17 && RIVER.x1 === 32);

console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
