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

export function updateFx(dt) {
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
