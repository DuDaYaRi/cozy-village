// 포근한 마을 — 도구 등급·사용 범위 (서버 src/world.js 의 toolTiles 와 같은 규칙)
import { G } from './core.js';
import { CFG, OBS, PLOT_MAP, S } from './state.js';
import { key, solidAt } from './map.js';
import { inFarmTile, waterAhead } from './interact.js';

// ── 도구 범위 ──────────────────────────────────────────
export function toolLevel(tool) {
  const t = S?.me?.tools || {};
  return Number(t[tool] || 0);
}
export function areaShape(tool) {
  const list = CFG.toolLevels && CFG.toolLevels[tool];
  if (!list) return 'single';
  const lv = toolLevel(tool);
  return (list[Math.min(lv, list.length - 1)] || list[0]).shape;
}
/** 서버(src/world.js)의 toolTiles 와 같은 규칙입니다. */
export function areaTiles(shape, fx, fy, dir) {
  const front = { gx: fx, gy: fy };
  if (shape === 'single' || !shape) return [front];
  const vertical = dir === 'up' || dir === 'down';
  if (shape === 'line3' || shape === 'line5') {
    const r = shape === 'line3' ? 1 : 2;
    const out = [];
    for (let d = -r; d <= r; d++) out.push(vertical ? { gx: fx + d, gy: fy } : { gx: fx, gy: fy + d });
    return out;
  }
  if (shape === 'square9') {
    const fwd = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const out = [];
    for (let depth = 0; depth < 3; depth++) {
      for (const side of [-1, 0, 1]) {
        out.push(vertical ? { gx: fx + side, gy: fy + fwd * depth } : { gx: fx + fwd * depth, gy: fy + side });
      }
    }
    return out;
  }
  return [front];
}
/** 이 칸에 지금 도구를 쓸 수 있는가(하이라이트 밝기용) */
export function tileReady(t, tool) {
  if (tool === 'rod') return G.scene === 'village' && !!waterAhead();
  if (G.scene !== 'farm') return false;
  if (!inFarmTile(t.gx, t.gy)) return false;
  if (solidAt(t.gx, t.gy)) return false;
  const k = key(t.gx, t.gy);
  if (OBS.has(k)) return false;
  const plot = PLOT_MAP.get(k);
  if (tool === 'hoe') return !plot;
  if (tool === 'water') return !!plot && !!plot.item && !plot.watered;
  return false;
}
