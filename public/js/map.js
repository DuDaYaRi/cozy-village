// 포근한 마을 — 충돌 지도 · 장면(바깥/집안) 정보 · BFS 길찾기
import { G, T } from './core.js';
import { CFG, OBS, S } from './state.js';

// ── 충돌 · 지도 ─────────────────────────────────────────
export const solidSet = new Set();
export function key(x, y) { return x + ',' + y; }

export function buildCollision() {
  solidSet.clear();
  for (const o of CFG.objects) {
    if (['house', 'shop', 'npc-house'].includes(o.type)) {
      for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) solidSet.add(key(x, y));
    } else if (o.type === 'bench') {
      solidSet.add(key(o.x, o.y)); solidSet.add(key(o.x + 1, o.y));
    } else if (o.type === 'fountain') {
      for (let x = o.x; x < o.x + 3; x++) for (let y = o.y; y < o.y + 3; y++) solidSet.add(key(x, y));
    } else if (o.type === 'stall') {
      for (let x = o.x; x < o.x + 2; x++) for (let y = o.y; y < o.y + 2; y++) solidSet.add(key(x, y));
    } else {
      solidSet.add(key(o.x, o.y));
    }
  }
  for (let y = 0; y < CFG.mapH; y++) {
    for (let x = 0; x < CFG.mapW; x++) {
      const c = CFG.ground[y][x];
      if (c === '#' || c === '~') solidSet.add(key(x, y));
    }
  }
}

export function obstaclesMap() {
  const m = new Map();
  for (const o of S?.obstacles || []) m.set(key(o.gx, o.gy), o.kind);
  return m;
}


export function sceneGround() {
  if (G.scene === 'world') return CFG.ground;
  const idx = Number(G.scene.split(':')[1]) || 0;
  return CFG.interiors[idx].ground;
}
export function sceneW() { return G.scene === 'world' ? CFG.mapW : CFG.interiors[Number(G.scene.split(':')[1]) || 0].w; }
export function sceneH() { return G.scene === 'world' ? CFG.mapH : CFG.interiors[Number(G.scene.split(':')[1]) || 0].h; }

export function solidAt(gx, gy) {
  if (gx < 0 || gy < 0 || gx >= sceneW() || gy >= sceneH()) return true;
  const c = sceneGround()[gy][gx];
  if (c === '#' || c === '~' || c === 'w') return true;
  if (G.scene === 'world') {
    if (solidSet.has(key(gx, gy))) return true;
    if (OBS.has(key(gx, gy))) return true;
  } else {
    const idx = Number(G.scene.split(':')[1]) || 0;
    // 침대 (2,3)~(3,4)
    if (gx >= 2 && gx <= 3 && gy >= 3 && gy <= 4) return true;
    if (idx < 0) return true;
  }
  return false;
}

export function canStand(x, y) {
  const x0 = x - 5, x1 = x + 5, y0 = y - 8, y1 = y + 2;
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

export function targetTile() {
  const f = tileOfFeet();
  const d = G.player.dir;
  return {
    gx: f.gx + (d === 'left' ? -1 : d === 'right' ? 1 : 0),
    gy: f.gy + (d === 'up' ? -1 : d === 'down' ? 1 : 0),
  };
}

// ── BFS 길찾기 ──────────────────────────────────────────
export function findPath(sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const W = sceneW(), H = sceneH();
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
      if (seen[ni] || solidAt(nx, ny)) continue;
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
