// 포근한 마을 — 충돌 지도 · 장면(농장/마을/집안) 정보 · BFS 길찾기
import { G, T } from './core.js';
import { CFG, OBS, S } from './state.js';

// ── 충돌 · 지도 ─────────────────────────────────────────
// v17: 바깥 지도가 농장(farm)·마을(village) 둘로 나뉘었습니다. 지도마다 충돌 집합을 따로 둡니다.
export const SOLID = { farm: new Set(), village: new Set() };
export function key(x, y) { return x + ',' + y; }
export const isMap = (s = G.scene) => s === 'farm' || s === 'village';
export const mapOf = (s = G.scene) => CFG.maps[s];
/** 예전 클라이언트가 보내는 'world' 장면은 농장으로 봅니다. */
export const sceneOfPeer = (peer) => (peer.scene === 'world' || !peer.scene ? 'farm' : peer.scene);

export function buildCollision() {
  for (const [name, m] of Object.entries(CFG.maps)) buildMapCollision(SOLID[name] = new Set(), m);
}

function buildMapCollision(solidSet, m) {
  for (const o of m.objects) {
    if (['house', 'shop', 'npc-house', 'hall'].includes(o.type)) {
      for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) solidSet.add(key(x, y));
    } else if (o.type === 'board') {
      for (let x = o.x; x < o.x + (o.w || 2); x++) solidSet.add(key(x, o.y));
    } else if (o.type === 'bench' || o.type === 'campfire') {
      // v23 — 모닥불 그림(32×28)도 두 칸 폭이라 bench 와 같이 두 칸을 막습니다.
      solidSet.add(key(o.x, o.y)); solidSet.add(key(o.x + 1, o.y));
    } else if (o.type === 'fountain') {
      for (let x = o.x; x < o.x + 3; x++) for (let y = o.y; y < o.y + 3; y++) solidSet.add(key(x, y));
    } else if (o.type === 'stall') {
      for (let x = o.x; x < o.x + 2; x++) for (let y = o.y; y < o.y + 2; y++) solidSet.add(key(x, y));
    } else if (o.type === 'picnic') {
      // v23 — 돗자리는 밟고 지나갈 수 있습니다(그림만 깔림).
    } else {
      solidSet.add(key(o.x, o.y));
    }
  }
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const c = m.ground[y][x];
      if (c === '#' || c === '~') solidSet.add(key(x, y));
    }
  }
}

export function obstaclesMap() {
  const m = new Map();
  for (const o of S?.obstacles || []) m.set(key(o.gx, o.gy), o.kind);
  return m;
}

export function interiorOf(s = G.scene) { return CFG.interiors[Number(String(s).split(':')[1]) || 0]; }
export function sceneGround(s = G.scene) { return isMap(s) ? mapOf(s).ground : interiorOf(s).ground; }
export function sceneW(s = G.scene) { return isMap(s) ? mapOf(s).w : interiorOf(s).w; }
export function sceneH(s = G.scene) { return isMap(s) ? mapOf(s).h : interiorOf(s).h; }

/** 농장 절임통 칸 번호 (없으면 -1) */
export function jarSlotAt(gx, gy) {
  const n = S?.life?.jars?.count || 0;
  for (let i = 0; i < n; i++) {
    const j = CFG.jarSlots[i];
    if (j && j.x === gx && j.y === gy) return i;
  }
  return -1;
}

export function penAt(gx,gy) {
  if (!S?.ranch) return false;
  for (const kind in S.ranch) {
    const at=CFG.stock?.[kind];
    if (at && gx>=at.gx && gx<at.gx+3 && gy>=at.gy && gy<at.gy+2) return true;
  }
  return false;
}
export function solidAt(gx, gy, s = G.scene) {
  if (gx < 0 || gy < 0 || gx >= sceneW(s) || gy >= sceneH(s)) return true;
  const c = sceneGround(s)[gy][gx];
  if (c === '#' || c === '~' || c === 'w') return true;
  if (isMap(s)) {
    if (SOLID[s].has(key(gx, gy))) return true;
    if (s === 'farm' && (OBS.has(key(gx, gy)) || penAt(gx,gy) || jarSlotAt(gx, gy) >= 0)) return true;
  } else {
    const idx = Number(s.split(':')[1]) || 0;
    // 침대 (2,3)~(3,4)
    if (gx >= 2 && gx <= 3 && gy >= 3 && gy <= 4) return true;
    if (idx < 0) return true;
  }
  return false;
}

// v18 ③ — 발밑 판정 박스 8×7px (가로 x±4, 세로 발끝 y+2 에서 위로 7px). v17 은 10×10 이라
// 1칸 통로에서 ±3px 만 어긋나도 걸렸습니다. 아래쪽 경계(y+2)는 그대로라 집안 문(6,8) 판정은 같습니다.
export const FOOT = { half: 4, up: 5, down: 2 };
export function canStand(x, y) {
  const x0 = x - FOOT.half, x1 = x + FOOT.half, y0 = y - FOOT.up, y1 = y + FOOT.down;
  for (let gy = Math.floor(y0 / T); gy <= Math.floor((y1 - 0.01) / T); gy++) {
    for (let gx = Math.floor(x0 / T); gx <= Math.floor((x1 - 0.01) / T); gx++) {
      if (solidAt(gx, gy)) return false;
    }
  }
  return true;
}

export function tileOfFeet(x = G.player.x, y = G.player.y) {
  return { gx: Math.floor(x / T), gy: Math.floor((y - 2) / T) };
}

/** v22 — 지도가 넓어지며 건물·강 자리가 바뀌었습니다. 예전에 저장된 자리가 막힌 칸이면 가까운 빈 칸으로 옮깁니다. */
export function nearestFree(x, y, maxRing = 14) {
  if (canStand(x, y)) return { x, y };
  for (let r = 1; r <= maxRing; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx * T, ny = y + dy * T;
        if (canStand(nx, ny)) return { x: nx, y: ny };
      }
    }
  }
  const sp = mapOf().warp;              // 마지막 수단 — 마을 입구 큰길
  return sp ? { x: sp.tx * T + 8, y: sp.rows[1] * T + 12 } : { x, y };
}

export function targetTile() {
  const f = tileOfFeet();
  const d = G.player.dir;
  return {
    gx: f.gx + (d === 'left' ? -1 : d === 'right' ? 1 : 0),
    gy: f.gy + (d === 'up' ? -1 : d === 'down' ? 1 : 0),
  };
}

// ── BFS 길찾기 ──────────────────────────────────────────
export function findPath(sx, sy, tx, ty, s = G.scene) {
  if (sx === tx && sy === ty) return [];
  const W = sceneW(s), H = sceneH(s);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return null;
  const start = sy * W + sx, goal = ty * W + tx;
  const prev = new Int32Array(W * H).fill(-1);
  const seen = new Uint8Array(W * H);
  const q = [start];
  seen[start] = 1;
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let iter = 0;
  while (head < q.length && iter++ < 9000) {
    const cur = q[head++];
    if (cur === goal) break;
    const cx = cur % W, cy = Math.floor(cur / W);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (seen[ni] || solidAt(nx, ny, s)) continue;
      seen[ni] = 1;
      prev[ni] = cur;
      q.push(ni);
    }
  }
  if (!seen[goal]) return null;
  const out = [];
  let cur = goal;
  while (cur !== start && cur !== -1) {
    out.push({ gx: cur % W, gy: Math.floor(cur / W) });
    cur = prev[cur];
  }
  return out.reverse();
}
