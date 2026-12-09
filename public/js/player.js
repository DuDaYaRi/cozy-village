// 포근한 마을 — 플레이어 이동·충돌 슬라이딩·발밑 먼지·카메라
import { G, T, clamp, lerp } from './core.js';
import { VH, VW, zoom } from './view.js';
import { sfx } from './audio.js';
import { canStand, isMap, mapOf, sceneH, sceneW, tileOfFeet } from './map.js';
import { leaveHouse } from './days.js';
import { goScene } from './life.js';

// ── 플레이어 이동 ────────────────────────────────────────
export const keys = new Set();
export let joy = { x: 0, y: 0, active: false };

export function movePlayer(dt) {
  const p = G.player;
  let dx = 0, dy = 0;
  if (keys.has('left')) dx -= 1;
  if (keys.has('right')) dx += 1;
  if (keys.has('up')) dy -= 1;
  if (keys.has('down')) dy += 1;
  if (joy.active) { dx += joy.x; dy += joy.y; }
  if (G.walkPath.length && !dx && !dy) {
    const n = G.walkPath[0];
    const tx = n.gx * T + 8, ty = n.gy * T + 12;
    const ddx = tx - p.x, ddy = ty - p.y;
    if (Math.hypot(ddx, ddy) < 3) G.walkPath.shift();
    else { dx = ddx; dy = ddy; }
  }
  const mag = Math.hypot(dx, dy);
  if (mag > 0.15) {
    if (mag > 1) { dx /= mag; dy /= mag; }
    const speed = (keys.has('shift') ? 92 : 66) * dt;
    const mx = dx * speed, my = dy * speed;

    if (Math.abs(dx) > 0.25) p.dir = dx > 0 ? 'right' : 'left';
    if (Math.abs(dy) > 0.55 && Math.abs(dy) >= Math.abs(dx)) p.dir = dy > 0 ? 'down' : 'up';

    let moved = false;
    if (mx && canStand(p.x + mx, p.y)) { p.x += mx; moved = true; }
    if (my && canStand(p.x, p.y + my)) { p.y += my; moved = true; }
    if (!moved && mx && my) {
      // 모서리에 걸리면 옆으로 살짝 비켜서 미끄러집니다.
      for (const s of [1, -1]) {
        if (canStand(p.x + mx * 0.5, p.y + s * 4) && canStand(p.x, p.y + s * 4)) {
          p.x += mx * 0.35; p.y += s * 2.2; moved = true; break;
        }
      }
    }
    p.moving = moved;
    if (moved) {
      // 한 걸음 주기를 약 0.5초로 — 4프레임이 눈에 보이게 흐릅니다
      p.anim += dt * ((keys.has('shift') ? 92 : 66) / 8.4);
      const now = performance.now();
      if (now - G.lastStepAt > 380) { G.lastStepAt = now; sfx('step'); }
      if (Math.random() < dt * 2) spawnDust(p.x, p.y + 1);
    }
  } else {
    p.moving = false;
    p.anim += dt * 1.2;
  }
  if (G.walkPath.length && Math.hypot(G.walkPath[0].gx * T + 8 - p.x, G.walkPath[0].gy * T + 12 - p.y) < 4) {
    G.walkPath.shift();
  }
  // 집안 문 앞까지 걸어가면 밖으로 나갑니다.
  if (!isMap()) {
    const idx = Number(G.scene.split(':')[1]) || 0;
    const f = tileOfFeet();
    if (f.gx === 6 && f.gy === 8) leaveHouse(idx);
    return;
  }
  // 큰길 끝까지 걸어가면 옆 지도로 넘어갑니다 (농장 ↔ 마을)
  const w = mapOf().warp;
  if (w && p.moving) {
    const f = tileOfFeet();
    const past = w.edge === 'east' ? f.gx >= w.x : f.gx <= w.x;
    if (past && w.rows.includes(f.gy)) {
      goScene(w.to, w.tx * T + 8, p.y, w.edge === 'east' ? 'right' : 'left');
    }
  }
}

export function spawnDust(x, y) {
  if (G.dust.length > 26) return;
  G.dust.push({ x: x + (Math.random() * 6 - 3), y, life: 0.35, t: 0 });
}

export function updateDust(dt) {
  for (const d of G.dust) { d.t += dt; d.y -= dt * 5; }
  G.dust = G.dust.filter((d) => d.t < d.life);
}

// ── 카메라 ──────────────────────────────────────────────
export function setCamera(dt) {
  const p = G.player;
  const viewW = VW / zoom, viewH = VH / zoom;
  const mapW = sceneW() * T, mapH = sceneH() * T;
  let tx = p.x - viewW / 2, ty = p.y - 20 - viewH / 2;
  tx = clamp(tx, 0, Math.max(0, mapW - viewW));
  ty = clamp(ty, 0, Math.max(0, mapH - viewH));
  if (!G.cam.init) { G.cam.x = tx; G.cam.y = ty; G.cam.init = true; }
  else {
    G.cam.x = lerp(G.cam.x, tx, Math.min(1, dt * 8));
    G.cam.y = lerp(G.cam.y, ty, Math.min(1, dt * 8));
  }
}

export function screenToWorld(clientX, clientY) {
  return { x: clientX / zoom + G.cam.x, y: clientY / zoom + G.cam.y };
}
