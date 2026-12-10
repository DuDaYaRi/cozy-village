// 포근한 마을 — 도구 타격 파편·물방울 효과
import { G, T, clamp } from './core.js';
import { ctx } from './view.js';

// ── 파편 · 물방울 ────────────────────────────────────────
export const FX_COLORS = {
  dirt: ['#7a5230', '#96683f', '#5d3d24', '#a8784a'],
  wood: ['#b9854a', '#8a5f37', '#d8ab6a'],
  stone: ['#b9b6ad', '#8f8d86', '#d8d5cb'],
  water: ['#8fd6f5', '#5fb4e0', '#c9ecfb'],
  leaf: ['#6aa84f', '#8fbf6a', '#4d7f38'],
  harvest: ['#ffd76a', '#f0a53a', '#fff3c0'],
  seed: ['#e8d08a', '#c9b06a'],
};

export function spawnBurst(x, y, kind, n = 7, spread = 2.4) {
  const colors = FX_COLORS[kind] || FX_COLORS.dirt;
  for (let i = 0; i < n; i++) {
    if (G.fx.length > 90) break;
    G.fx.push({
      x: x + (Math.random() - 0.5) * spread * 6,
      y: y + (Math.random() - 0.5) * 3,
      vx: (Math.random() - 0.5) * 34,
      vy: -Math.random() * 26 - 4,
      g: kind === 'water' ? 120 : 90,
      t: 0,
      life: 0.34 + Math.random() * 0.42,
      c: colors[(Math.random() * colors.length) | 0],
      s: Math.random() < 0.35 ? 2 : 1,
    });
  }
}

/** 바라보는 칸(들)에 도구별 파편을 뿌립니다. */
export function impactFx(tiles, kind) {
  for (const t of tiles || []) {
    const cx = t.gx * T + 8, cy = t.gy * T + 11;
    if (kind === 'water') {
      spawnBurst(cx, cy - 6, 'water', 6, 2.6);
      spawnBurst(cx, cy, 'water', 3, 1.4);
    } else if (kind === 'harvest') {
      spawnBurst(cx, cy - 4, 'harvest', 7, 1.8);
    } else if (kind === 'seed') {
      spawnBurst(cx, cy - 2, 'seed', 4, 1.2);
    } else {
      spawnBurst(cx, cy, kind, 5, 2.2);
    }
  }
}

// ── v18 ⑤ 타격감: 히트스톱 · 화면 흔들림 · 진동 ─────────────
// 도구로 무언가를 '쳤을 때'만 부릅니다(괭이로 밭 갈기, 돌·나무·잡초·나뭇가지 치우기).
// 물 주기·씨앗 심기·수확·헛스윙에는 쓰지 않습니다.
export const HIT_STOP_MS = 50;
export const SHAKE_MS = 80;
export function hitFeel(amp = 1) {
  const now = performance.now();
  G.hitStopUntil = now + HIT_STOP_MS;
  G.shake = { until: now + SHAKE_MS, amp: clamp(Math.round(amp), 1, 2), t0: now };
  // Android 진동(지원하는 브라우저만, iOS Safari 는 무시됨)
  try { if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(12); } catch { /* noop */ }
}
/** 흔들림 오프셋(월드 정수 px). 20ms마다 방향을 바꾸고 마지막 절반은 1px 로 줄어듭니다. */
export function shakeOffset() {
  const s = G.shake;
  const now = performance.now();
  if (!s || now >= s.until) return { x: 0, y: 0 };
  const k = Math.floor((now - s.t0) / 20);
  const amp = now - s.t0 > SHAKE_MS / 2 ? 1 : s.amp;
  const dirs = [[1, 0], [-1, 1], [0, -1], [-1, 0]];
  const [ux, uy] = dirs[k % dirs.length];
  return { x: ux * amp, y: uy * amp };
}

// ── 치운 장애물 잔상 ─────────────────────────────────────
// 나무·돌이 툭 사라지지 않고 0.3초 동안 눌리며 흐려집니다(actors.js 의 drawObjects 가 그립니다).
export const GHOST_LIFE = 0.3;
// v19 — hold 초 동안은 그대로 서 있다가(도구가 닿기 전) 그 뒤에 눌리며 사라집니다. 아이템은 입력 즉시 들어오지만
// 장애물은 타격 순간에 쓰러져 모션과 결과가 따로 놀지 않습니다.
export function spawnGhost(kind, gx, gy, hold = 0) {
  (G.ghosts ||= []).push({ kind, gx, gy, t: -hold });
}
export function dropGhost(gx, gy) {
  if (G.ghosts) G.ghosts = G.ghosts.filter((g) => !(g.gx === gx && g.gy === gy));
}

export function updateFx(dt) {
  if (G.ghosts && G.ghosts.length) {
    for (const g of G.ghosts) g.t += dt;
    G.ghosts = G.ghosts.filter((g) => g.t < GHOST_LIFE);
  }
  for (const p of G.fx) {
    p.t += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  G.fx = G.fx.filter((p) => p.t < p.life);
}

export function drawFx() {
  for (const p of G.fx) {
    const a = clamp(1 - p.t / p.life, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.c;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  ctx.globalAlpha = 1;
}
