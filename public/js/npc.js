// 포근한 마을 — 주민(NPC) 시간대별 일과 이동
import { G, T, clamp } from './core.js';
import { CFG } from './state.js';
import { clockMinute } from './net.js';
import { findPath, tileOfFeet } from './map.js';

// ── NPC ─────────────────────────────────────────────────
export function initNPCs() {
  G.npcs = Object.entries(CFG.villagers).map(([id, v]) => {
    const spot = v.spots[v.schedule[0].spot];
    return {
      id, name: v.name, role: v.role, look: v.look, lines: v.lines, schedule: v.schedule, spots: v.spots,
      x: spot.x * T + 8, y: spot.y * T + 12, dir: spot.dir || 'down',
      spot: v.schedule[0].spot, path: [], moving: false, anim: 0,
      bubble: null, bubbleAt: 0, idleAt: performance.now() + Math.random() * 2000,
    };
  });
}

export function npcSpotFor(v, minute) {
  const m = clamp(minute, 360, 1559);
  for (const e of v.schedule) if (m >= e.from && m < e.to) return e.spot;
  return v.schedule[v.schedule.length - 1].spot;
}

export function updateNPCs(dt) {
  const minute = clockMinute();
  for (const n of G.npcs) {
    const want = npcSpotFor(n, minute);
    if (want !== n.spot) {
      n.spot = want;
      const sp = n.spots[want];
      const start = tileOfFeet(n.x, n.y);
      const path = findPath(start.gx, start.gy, sp.x, sp.y, 'village');
      n.path = path || [];
      n.moving = n.path.length > 0;
      if (!path) {
        n.x = sp.x * T + 8; n.y = sp.y * T + 12; n.moving = false;
      }
    }
    if (n.path.length) {
      const next = n.path[0];
      const tx = next.gx * T + 8, ty = next.gy * T + 12;
      const dx = tx - n.x, dy = ty - n.y;
      const dist = Math.hypot(dx, dy);
      const spd = 40 * dt;   // v22 — 지도가 넓어져 주민 걷는 속도를 조금 올렸습니다(30→40px/s).
      if (dist <= spd) {
        n.x = tx; n.y = ty;
        n.path.shift();
      } else {
        n.x += (dx / dist) * spd;
        n.y += (dy / dist) * spd;
        n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
      n.moving = true;
      n.anim += dt * 6;
    } else {
      n.moving = false;
      n.dir = n.spots[n.spot]?.dir || n.dir;
      n.anim += dt * 1.4;
    }
  }
}
