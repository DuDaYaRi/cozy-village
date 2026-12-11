// 포근한 마을 — 플레이어 이동·충돌 슬라이딩·발밑 먼지·카메라
import { G, T, clamp } from './core.js';
import { VH, VW, setCamDev, snap, toWorld, zoom } from './view.js';
import { sfx } from './audio.js';
import { canStand, isMap, mapOf, sceneGround, sceneH, sceneW, tileOfFeet } from './map.js';
import { PLOT_MAP } from './state.js';
import { leaveHouse } from './days.js';
import { goScene } from './life.js';
import { shakeOffset } from './fx.js';
import { occBoxes } from './actors.js';   // v20 2단계 — 지붕이 화면 위로 잘리지 않게 카메라를 올려보는 데 씀

// ── 플레이어 이동 ────────────────────────────────────────
export const keys = new Set();
export let joy = { x: 0, y: 0, active: false };

export const WALK_SPEED = 66;      // px/s
export const RUN_SPEED = 92;       // Shift
export const JOY_FULL_AT = 0.6;    // 조이스틱을 이만큼 넘게 밀면 최대 속도, 그 아래는 JOY_SLOW 배
export const JOY_SLOW = 0.5;
export const NUDGE_MAX = 6;        // 모서리에 걸렸을 때 옆으로 비켜 주는 최대 거리(px)

// v18 ④ — 방향 키를 누른 순서. 동시에 눌려 있으면 마지막에 누른 쪽이 이깁니다(좌+우 → 나중 것).
const DIRS = ['left', 'right', 'up', 'down'];
let dirOrder = [];
export function pressKey(k) {
  if (keys.has(k)) return;              // OS 키 반복은 순서를 바꾸지 않습니다
  keys.add(k);
  if (DIRS.includes(k)) { dirOrder = dirOrder.filter((d) => d !== k); dirOrder.push(k); }
}
export function releaseKey(k) {
  keys.delete(k);
  dirOrder = dirOrder.filter((d) => d !== k);
}
export function clearKeys() { keys.clear(); dirOrder = []; }
const running = () => keys.has('shiftL') || keys.has('shiftR');
/** 눌려 있는 방향 키 중 마지막에 누른 것 (only 로 축을 거를 수 있음) */
function lastHeld(only) {
  for (let i = dirOrder.length - 1; i >= 0; i--) {
    const d = dirOrder[i];
    if (keys.has(d) && (!only || only.includes(d))) return d;
  }
  return null;
}

/** v18 ④ — 조이스틱을 8방향으로 맞추고 2단 속도로 나눕니다. */
export function snapJoy(x, y) {
  const mag = Math.hypot(x, y);
  if (mag < 1e-3) return { x: 0, y: 0, k: 0 };
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
  const r = (v) => Math.round(v * 1e6) / 1e6;   // cos(90°) 같은 1e-17 찌꺼기를 0 으로
  return { x: r(Math.cos(a)), y: r(Math.sin(a)), k: mag >= JOY_FULL_AT ? 1 : JOY_SLOW };
}

/** 바라보는 방향. 키보드는 마지막에 누른 방향, 조이스틱·길찾기는 우세한 축(1.2배 히스테리시스). */
function faceToward(p, dx, dy, fromKeys) {
  if (fromKeys) { const d = lastHeld(); if (d) p.dir = d; return; }
  const ax = Math.abs(dx), ay = Math.abs(dy);
  const horiz = dx > 0 ? 'right' : 'left', vert = dy > 0 ? 'down' : 'up';
  if (ax > ay * 1.2) p.dir = horiz;
  else if (ay > ax * 1.2) p.dir = vert;
  else if (p.dir !== horiz && p.dir !== vert) p.dir = ay >= ax ? vert : horiz; // 대각: 지금 방향이 맞으면 유지
}

/**
 * v18 ③ — 한 축으로 d 만큼 움직입니다. 막히면 갈 수 있는 데까지만(벽에 딱 붙게) 이분 탐색으로 움직입니다.
 * 6번 반으로 나눠 프레임당 이동량(≈1.1px)의 1/64(≈0.02px)까지 붙습니다. 움직인 양을 돌려줍니다.
 */
function moveAxis(p, ax, d) {
  if (!d) return 0;
  const ok = (v) => (ax === 'x' ? canStand(p.x + v, p.y) : canStand(p.x, p.y + v));
  // 이미 막힌 칸 안에 끼어 있으면(장애물이 발밑에 새로 생긴 경우 등) 빠져나가게 둡니다.
  if (ok(d) || !canStand(p.x, p.y)) { p[ax] += d; return d; }
  const sg = Math.sign(d);
  let lo = 0, hi = Math.abs(d);
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2;
    if (ok(sg * mid)) lo = mid; else hi = mid;
  }
  if (lo > 0) { p[ax] += sg * lo; return sg * lo; }
  return 0;
}

/**
 * v18 ③ — 한 방향으로 걷다가 모서리에 걸리면, 수직 축으로 최대 NUDGE_MAX px 안에 지나갈 틈이 있는 쪽으로 비켜 줍니다.
 * perp = 비킬 축, d = 막힌 축의 이번 프레임 이동량, maxStep = 이번 프레임에 움직일 수 있는 거리(속도×dt, 프레임과 무관).
 * 양쪽이 같은 거리에서 열리면(기둥 한가운데) 비키지 않습니다 — 좌우로 떨지 않게.
 */
function nudge(p, perp, d, maxStep) {
  const at = (po, ao) => (perp === 'x' ? canStand(p.x + po, p.y + ao) : canStand(p.x + ao, p.y + po));
  const open = { '-1': true, '1': true };
  for (let o = 1; o <= NUDGE_MAX; o++) {
    const ok = [];
    for (const s of [-1, 1]) {
      if (!open[s]) continue;
      if (!at(s * o, 0)) { open[s] = false; continue; }   // 옆으로 비키는 길 자체가 막힘
      if (at(s * o, d)) ok.push(s);
    }
    if (ok.length === 1) { p[perp] += ok[0] * Math.min(o, maxStep); return true; }
    if (ok.length === 2 || (!open['-1'] && !open['1'])) return false;
  }
  return false;
}

/** 발밑 지면 — 발소리 4종(풀/흙/돌/나무) */
export function surfaceAt(x = G.player.x, y = G.player.y) {
  const f = tileOfFeet(x, y);
  const row = sceneGround()[f.gy];
  const c = row ? row[f.gx] : '.';
  if (G.scene === 'farm' && PLOT_MAP.has(f.gx + ',' + f.gy)) return 'dirt';
  if (c === ':' || c === '=') return 'stone';
  if (c === 'B' || c === 'f') return 'wood';
  if (c === 's') return 'dirt';
  return 'grass';
}

export function movePlayer(dt) {
  const p = G.player;
  const wasMoving = p.moving;
  let dx = 0, dy = 0, speedK = 1;
  // 키보드 — 축마다 마지막에 누른 방향
  const h = lastHeld(['left', 'right']), v = lastHeld(['up', 'down']);
  if (h) dx = h === 'left' ? -1 : 1;
  if (v) dy = v === 'up' ? -1 : 1;
  const fromKeys = !!(dx || dy);
  // 조이스틱 — 키보드가 없을 때만, 8방향 · 2단 속도
  if (!fromKeys && joy.active && (joy.x || joy.y)) {
    const s = snapJoy(joy.x, joy.y);
    dx = s.x; dy = s.y; speedK = s.k;
  }
  if (G.walkPath.length && !dx && !dy) {
    const n = G.walkPath[0];
    const tx = n.gx * T + 8, ty = n.gy * T + 12;
    const ddx = tx - p.x, ddy = ty - p.y;
    if (Math.hypot(ddx, ddy) < 3) G.walkPath.shift();
    else { dx = ddx; dy = ddy; }
  }
  const mag = Math.hypot(dx, dy);
  if (mag > 0.15) {
    dx /= mag; dy /= mag;
    const speed = (running() ? RUN_SPEED : WALK_SPEED) * speedK;
    const step = speed * dt;
    const mx = dx * step, my = dy * step;

    faceToward(p, dx, dy, fromKeys);

    const ax = moveAxis(p, 'x', mx);
    const ay = moveAxis(p, 'y', my);
    let moved = Math.abs(ax) + Math.abs(ay) > 1e-4;
    // 한 방향 입력이 모서리에 걸렸으면 옆으로 비켜 줍니다(전 방향).
    if (my && !mx && Math.abs(ay) < Math.abs(my) * 0.5) moved = nudge(p, 'x', my, step) || moved;
    else if (mx && !my && Math.abs(ax) < Math.abs(mx) * 0.5) moved = nudge(p, 'y', mx, step) || moved;

    p.moving = moved;
    if (moved) {
      // v18 ④ — 출발하는 프레임에 바로 첫 걸음(1번 프레임), 그 뒤엔 실제 속도에 맞춰 흐릅니다.
      if (!wasMoving) p.anim = 1;
      else p.anim += dt * (speed / 8.4);
      // v18 ⑤ — 발소리는 타이머가 아니라 발이 닿는 프레임(0·2번)에 맞춥니다.
      const f = Math.floor(p.anim) % 4;
      if (f !== G.stepFrame && (f === 0 || f === 2)) {
        const surface = surfaceAt();
        sfx('step-' + surface);
        G.stepCount = (G.stepCount || 0) + 1;
        G.lastStep = { surface, frame: f, at: performance.now() };
      }
      G.stepFrame = f;
      if (Math.random() < dt * 2) spawnDust(p.x, p.y + 1);
    } else G.stepFrame = -1;
  } else {
    // 멈춰 있는 동안은 걷기 위상을 돌리지 않습니다(다음 출발이 늘 같은 첫 걸음).
    p.moving = false;
    G.stepFrame = -1;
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
// v18 ② — lerp 없이 바로 따라갑니다(멈춘 뒤 미끄러짐 없음). 플레이어 위치를 디바이스 픽셀 격자에 맞춘 다음 가운데에 두므로
// 걷는 동안 화면 속 캐릭터 자리가 흔들리지 않습니다. 화면보다 작은 장면(집안 192×144px 등)은 가운데 정렬합니다.
// v20 2단계 — 지도 위쪽 여백: 가까이 있는 tall 구조물의 지붕 꼭대기까지 화면에 들어오도록 카메라를 최대 96px 올려봅니다.
//   지도 바깥(y<0)은 render.js 가 숲 그라데이션으로 채웁니다.
export const TOP_PAD = 96;
export function setCamera(dt = 0) {
  const p = G.player;
  const viewW = VW / zoom, viewH = VH / zoom;
  const mapW = sceneW() * T, mapH = sceneH() * T;
  let tx = snap(p.x) - snap(viewW / 2);
  // v20 — 카메라 중심을 발밑에서 40px 위로 올려, 커진 집·나무의 윗부분이 화면 밖으로 덜 잘리게 합니다.
  let ty = snap(p.y - 40) - snap(viewH / 2);
  const pad = isMap() ? TOP_PAD : 0;
  // 앞뒤 가까이(발밑 3칸 위 ~ 2칸 아래)에 있는 tall 구조물 중 가장 높은 지붕 꼭대기.
  // 멀리서 지나가기만 할 때는 카메라가 흔들리지 않게 가까운 것만 봅니다.
  let roof = Infinity;
  for (const b of occBoxes) {
    if (!b.key.startsWith('obj:')) continue;                 // 장애물 나무는 높이가 낮아 뺍니다
    if (p.x > b.l - 8 && p.x < b.r + 8 && b.sort > p.y - 48 && b.sort < p.y + 32) roof = Math.min(roof, b.t);
  }
  const want = roof < Infinity ? Math.min(72, Math.max(0, ty - Math.max(roof - 6, p.y + 20 - viewH))) : 0;
  const d = Math.max(0, Math.min(0.1, dt));
  G.cam.look = (G.cam.look || 0) + (want - (G.cam.look || 0)) * (1 - Math.exp(-d / 0.18));
  if (Math.abs(G.cam.look - want) < 0.5) G.cam.look = want;
  ty = snap(ty - (G.cam.look || 0));
  tx = mapW <= viewW ? (mapW - viewW) / 2 : clamp(tx, 0, mapW - viewW);
  ty = mapH <= viewH ? (mapH - viewH) / 2 : clamp(ty, -pad, mapH - viewH);
  G.cam.x = tx; G.cam.y = ty; G.cam.init = true;
  const sh = shakeOffset();
  setCamDev(tx + sh.x, ty + sh.y);
}

export function screenToWorld(clientX, clientY) {
  return toWorld(clientX, clientY);
}
