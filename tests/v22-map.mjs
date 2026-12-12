// v22 — 넓어진 지도(농장·마을 52×58) 검증: 좌표 정합성 · 광장→회관 직선 큰길 · 주민 동선 · 기존 데이터 좌표 보존
// 서버 없이 도는 단위 테스트입니다.  실행: node tests/v22-map.mjs
import {
  FARM_MAP_W, VILLAGE_MAP_W, MAP_W, MAP_H, ROAD_ROWS, FARM,
  HALL, SHOP, BOARD, PLAZA, RIVER, NPC_HOUSES, WARPS, TRACE_SLOTS,
  GROUND, VILLAGE_GROUND, BLOCKED_GROUND,
  VILLAGERS, STORY, STORY_DECOR, SPAWN, SPAWN2, JAR_SLOTS, BIN,
  buildFarmGround, buildVillageGround, farmGroundOk, initialObstacles, respawnPlan,
} from '../src/world.js';

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log(`✔ ${name}`); }
  else { fail++; console.log(`✘ ${name}${detail ? ' — ' + detail : ''}`); }
}

const vg = (x, y) => (y < 0 || y >= MAP_H || x < 0 || x >= VILLAGE_MAP_W ? '#' : VILLAGE_GROUND[y][x]);
const fg = (x, y) => (y < 0 || y >= MAP_H || x < 0 || x >= FARM_MAP_W ? '#' : GROUND[y][x]);

// 클라이언트(map.js buildMapCollision)와 같은 충돌 집합
function solidSet(map) {
  const s = new Set();
  const k = (x, y) => x + ',' + y;
  for (const o of map.objects) {
    if (['house', 'shop', 'npc-house', 'hall'].includes(o.type)) {
      for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) s.add(k(x, y));
    } else if (o.type === 'board') {
      for (let x = o.x; x < o.x + (o.w || 2); x++) s.add(k(x, o.y));
    } else if (o.type === 'bench') {
      s.add(k(o.x, o.y)); s.add(k(o.x + 1, o.y));
    } else if (o.type === 'fountain') {
      for (let x = o.x; x < o.x + 3; x++) for (let y = o.y; y < o.y + 3; y++) s.add(k(x, y));
    } else if (o.type === 'stall') {
      for (let x = o.x; x < o.x + 2; x++) for (let y = o.y; y < o.y + 2; y++) s.add(k(x, y));
    } else s.add(k(o.x, o.y));
  }
  return s;
}
const villageSolid = solidSet({ objects: (await import('../src/world.js')).VILLAGE_OBJECTS });
const farmSolid = solidSet({ objects: (await import('../src/world.js')).OBJECTS });
const walkV = (x, y) => !BLOCKED_GROUND.has(vg(x, y)) && !villageSolid.has(x + ',' + y);
const walkF = (x, y) => !BLOCKED_GROUND.has(fg(x, y)) && !farmSolid.has(x + ',' + y);

// ── 1. 크기 ────────────────────────────────────────────────
check('농장 지도 50칸 이상 · 56줄 이상', FARM_MAP_W >= 50 && MAP_H >= 56, `${FARM_MAP_W}×${MAP_H}`);
check('마을 지도 50칸 이상 · 56줄 이상', VILLAGE_MAP_W >= 50 && MAP_H >= 56, `${VILLAGE_MAP_W}×${MAP_H}`);
check('지도 바닥 줄 수가 MAP_H 와 같음', VILLAGE_GROUND.length === MAP_H && GROUND.length === MAP_H);
check('모든 바닥 줄 길이가 지도 폭과 같음', VILLAGE_GROUND.every((r) => r.length === VILLAGE_MAP_W) && GROUND.every((r) => r.length === FARM_MAP_W));
check('큰길 3칸 이상', ROAD_ROWS.length >= 3, ROAD_ROWS.join(','));
check('두 지도 큰길 줄이 같음', WARPS.farm.rows.join() === WARPS.village.rows.join());

// ── 2. 광장 → 회관 직선 큰길 ───────────────────────────────
const axis = [];
for (let y = HALL.y + HALL.h; y <= PLAZA.y1 - 1; y++) for (let x = HALL.doorX - 2; x <= HALL.doorX + 2; x++) axis.push([x, y]);
check('회관 문 앞(19,9)은 걸을 수 있음', walkV(HALL.doorX, HALL.y + HALL.h));
check('광장 북쪽 진입점(19,17)은 광장', vg(HALL.doorX, PLAZA.y1) === '=');
check('회관 진입로 폭 5칸이 모두 길', axis.every(([x, y]) => vg(x, y) === ':' && !villageSolid.has(x + ',' + y)),
  axis.filter(([x, y]) => vg(x, y) !== ':' || villageSolid.has(x + ',' + y)).map(([x, y]) => `${x},${y}:${vg(x, y)}`).join(' '));
let straight = true;
for (let y = HALL.y + HALL.h; y <= PLAZA.y1; y++) if (!walkV(HALL.doorX, y)) straight = false;
check('문 앞 → 광장까지 한 줄(x19)에 막는 것 없음', straight);
check('회관·잡화점이 겹치지 않음', SHOP.y >= HALL.y + HALL.h || SHOP.y + SHOP.h <= HALL.y || SHOP.x >= HALL.x + HALL.w || SHOP.x + SHOP.w <= HALL.x);
check('잡화점이 광장 서쪽 옆', SHOP.x + SHOP.w <= PLAZA.x1, `shop x${SHOP.x}~${SHOP.x + SHOP.w - 1}, plaza x${PLAZA.x1}`);
check('회관 앞마당(19,10) 걸을 수 있음', walkV(HALL.doorX, HALL.y + HALL.h + 4));

// ── 3. 건물·소품 좌표 ──────────────────────────────────────
check('NPC 집 4채', NPC_HOUSES.length === 4, `${NPC_HOUSES.length}채`);
check('NPC 집 id 중복 없음', new Set(NPC_HOUSES.map((h) => h.id)).size === 4);
for (const h of NPC_HOUSES) {
  check(`${h.name} 문 앞(${h.doorX},${h.y + h.h}) 걸을 수 있음`, walkV(h.doorX, h.y + h.h), vg(h.doorX, h.y + h.h));
  check(`${h.name} 지도 안에 있음`, h.x > 1 && h.x + h.w < VILLAGE_MAP_W - 1 && h.y > 1 && h.y + h.h < MAP_H - 1);
}
check('잡화점 문 앞 걸을 수 있음', walkV(SHOP.doorX, SHOP.y + SHOP.h));
check('게시판 앞 걸을 수 있음', walkV(BOARD.x, BOARD.y + 1));
check('생활 흔적 10칸이 모두 걸을 수 있는 땅', TRACE_SLOTS.every((t) => walkV(t.x, t.y)),
  TRACE_SLOTS.filter((t) => !walkV(t.x, t.y)).map((t) => `${t.x},${t.y}`).join(' '));
check('강이 지도 세로를 가로지름', RIVER.x1 > PLAZA.x2 && RIVER.x2 < VILLAGE_MAP_W - 2);
check('다리 3칸이 강을 건넘', RIVER.bridge.every((y) => [RIVER.x1, RIVER.x2].every((x) => vg(x, y) === 'B') && [RIVER.x1 - 1, RIVER.x2 + 1].every((x) => walkV(x, y))));

// 마을 장식물이 물·절벽 위에 놓이지 않았는지
const bad = (await import('../src/world.js')).VILLAGE_OBJECTS.filter((o) => ['~', '#'].includes(vg(o.x, o.y)));
check('마을 장식물이 물/절벽 위에 없음', bad.length === 0, bad.map((o) => `${o.type}@${o.x},${o.y}`).join(' '));

// ── 4. 주민 4명 동선 ───────────────────────────────────────
function reachable(walk, sx, sy, W) {
  const seen = new Set([sx + ',' + sy]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= MAP_H) continue;
      const k = nx + ',' + ny;
      if (seen.has(k) || !walk(nx, ny)) continue;
      seen.add(k); q.push([nx, ny]);
    }
  }
  return seen;
}
const fromEntrance = reachable(walkV, 3, ROAD_ROWS[0], VILLAGE_MAP_W);
for (const [id, v] of Object.entries(VILLAGERS)) {
  for (const [name, sp] of Object.entries(v.spots)) {
    check(`${v.name} ${name}(${sp.x},${sp.y}) 걸을 수 있고 큰길에서 닿음`,
      walkV(sp.x, sp.y) && fromEntrance.has(sp.x + ',' + sp.y), vg(sp.x, sp.y));
  }
}

// ── 5. 스토리 지점 ─────────────────────────────────────────
for (const ev of STORY) {
  check(`${ev.id} 시작 지점(${ev.at.x},${ev.at.y}) 걸을 수 있음`, walkV(ev.at.x, ev.at.y), vg(ev.at.x, ev.at.y));
  for (const part of Object.values(ev.parts)) {
    if (part.at) check(`${ev.id} ${part.label} 자리 걸을 수 있음`, walkV(part.at.x, part.at.y));
  }
}
check('풍년 깃발 자리 마을 안', STORY_DECOR.flag.map === 'village' && vg(STORY_DECOR.flag.x, STORY_DECOR.flag.y) !== '#');
check('우편함 자리 농장 안', STORY_DECOR.mailbox.map === 'farm' && fg(STORY_DECOR.mailbox.x, STORY_DECOR.mailbox.y) !== '#');

// ── 6. 기존 D1 데이터 좌표 보존 ────────────────────────────
// 운영 D1의 밭·장애물은 x0~35, y0~45(옛 농장)에 저장돼 있습니다. 그 자리가 그대로 밭이어야 합니다.
const oldFarm = [[10, 20], [20, 25], [28, 20], [5, 15], [12, 14]];
check('옛 농장 왼쪽·위 좌표가 그대로 밭', oldFarm.every(([x, y]) => farmGroundOk(x, y)),
  oldFarm.filter(([x, y]) => !farmGroundOk(x, y)).map(([x, y]) => `${x},${y}:${fg(x, y)}`).join(' '));
check('옛 농장 오른쪽 경계(x34,35)가 더 이상 절벽이 아님', [[34, 20], [35, 20], [34, 40]].every(([x, y]) => fg(x, y) !== '#'));
check('농장이 넓어져 새 밭자리(x40,y20) 생김', farmGroundOk(40, 20) && farmGroundOk(40, 40));
check('큰길 위는 밭이 아님', !farmGroundOk(20, ROAD_ROWS[0]));
const seeded = initialObstacles('V22MAP');
check('장애물이 모두 농장 안 걸을 수 있는 땅', seeded.every((o) => !BLOCKED_GROUND.has(fg(o.gx, o.gy))), String(seeded.length));
check('큰길 위에 장애물 없음', seeded.every((o) => !ROAD_ROWS.includes(o.gy)));
const spawnPlan = respawnPlan('V22MAP', 7, new Set(), 0);
check('하루 재생 계획이 농장 안 밭자리', spawnPlan.every((o) => farmGroundOk(o.gx, o.gy)), String(spawnPlan.length));

// ── 7. 농장 · 입구 ─────────────────────────────────────────
check('농장 스폰 자리 걸을 수 있음', walkF(Math.floor(SPAWN.x / 16), Math.floor((SPAWN.y - 2) / 16)));
check('두 번째 스폰 자리 걸을 수 있음', walkF(Math.floor(SPAWN2.x / 16), Math.floor((SPAWN2.y - 2) / 16)));
check('농장 오른쪽 끝 큰길로 마을에 감', walkF(WARPS.farm.x, ROAD_ROWS[0]) && walkF(WARPS.farm.x, ROAD_ROWS[1]));
check('마을 왼쪽 끝 큰길로 농장에 감', walkV(0, ROAD_ROWS[0]) && walkV(1, ROAD_ROWS[1]));
check('마을 입구에서 광장까지 걸어서 닿음', fromEntrance.has(PLAZA.x1 + ',' + PLAZA.y1));
check('큰길에서 남쪽 들판 쉼터까지 걸어서 닿음', fromEntrance.has('19,44') && fromEntrance.has('15,45') && fromEntrance.has('22,45'));
const farmReach = reachable(walkF, Math.floor(SPAWN.x / 16), Math.floor((SPAWN.y - 2) / 16), FARM_MAP_W);
check('농장 스폰에서 마을 가는 길까지 닿음', farmReach.has(WARPS.farm.x + ',' + ROAD_ROWS[0]));
check('농장 스폰에서 출하함 앞 닿음', farmReach.has(BIN.x + ',' + (BIN.y + 1)));
check('농장 스폰에서 절임통 앞 닿음', farmReach.has(JAR_SLOTS[0].x + ',' + (JAR_SLOTS[0].y + 1)));
check('농장 새 땅(x40,y40)까지 걸어서 닿음', farmReach.has('40,40'), [...farmReach].length + '칸');
check('밭 전체가 농장 지도 안', FARM.x2 < FARM_MAP_W - 2 && FARM.y2 < MAP_H - 2);

// ── 8. 다시 그려도 같은 지도 ───────────────────────────────
check('buildVillageGround 재현성', buildVillageGround().join('\n') === VILLAGE_GROUND.join('\n'));
check('buildFarmGround 재현성', buildFarmGround().join('\n') === GROUND.join('\n'));

console.log(`\n${pass} 통과 · ${fail} 실패`);
process.exit(fail ? 1 : 0);
