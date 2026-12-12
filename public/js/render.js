// 포근한 마을 — 한 프레임 그리기: 조준 하이라이트 · 먼지 · 시간대 색조 · 전체 합성
import { G, T } from './core.js';
import { DPR, VW, camDev, canvas, ctx, zoom } from './view.js';
import { clockMinute } from './net.js';
import { OBS, PLOT_MAP } from './state.js';
import { isMap, key, sceneH, sceneW, targetTile, tileOfFeet } from './map.js';
import { drawGround } from './ground.js';
import { drawObjects } from './actors.js';
import { drawFx } from './fx.js';
import { areaShape, areaTiles, tileReady } from './tools.js';
import { modalOpen, targetActionInfo } from './interact.js';
import { FISHING, drawBobber, drawFestival, drawFishingUI } from './life.js';
import { drawStoryFx } from './story.js';
import { drawRain } from './weatherfx.js';
import { drawTraces } from './traces.js';

export let now = 0;

export function drawTarget() {
  if (G.hideTarget) return;
  if (modalOpen() || G.sleeping || FISHING.phase) return;
  // 조준 칸은 농장에서만 — 마을에서는 낚싯대를 들었을 때만 강 쪽 칸을 보여 줍니다.
  if (G.scene !== 'farm' && !(G.scene === 'village' && G.tool === 'rod')) return;
  const tg = targetTile();
  // 장애물·다 자란 작물은 들고 있는 도구와 상관없이 그 한 칸을 바로 칠 수 있습니다.
  const fk = key(tg.gx, tg.gy);
  const direct = G.scene === 'farm' && (OBS.has(fk) || !!PLOT_MAP.get(fk)?.ready);
  const useArea = !direct && G.scene === 'farm' && (G.tool === 'hoe' || G.tool === 'water');
  const shape = useArea ? areaShape(G.tool) : 'single';
  const tiles = areaTiles(shape, tg.gx, tg.gy, G.player.dir);
  const action = targetActionInfo();
  const multi = tiles.length > 1;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const t of tiles) {
    const ok = direct || tileReady(t, G.tool);
    const x = t.gx * T, y = t.gy * T;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + T); maxY = Math.max(maxY, y + T);
    ctx.fillStyle = ok ? 'rgba(255,240,170,0.20)' : multi ? 'rgba(120,140,120,0.14)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, T, T);
    ctx.strokeStyle = ok ? 'rgba(255,228,120,0.9)' : 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    if (!multi) {
      ctx.fillStyle = ok ? '#ffe478' : 'rgba(255,255,255,0.85)';
      ctx.fillRect(x, y, 3, 1); ctx.fillRect(x, y, 1, 3);
      ctx.fillRect(x + T - 3, y, 3, 1); ctx.fillRect(x + T - 1, y, 1, 3);
      ctx.fillRect(x, y + T - 1, 3, 1); ctx.fillRect(x, y + T - 3, 1, 3);
      ctx.fillRect(x + T - 3, y + T - 1, 3, 1); ctx.fillRect(x + T - 1, y + T - 3, 1, 3);
    }
  }
  // 3칸·5칸·9칸은 전체를 한 덩어리로 보이게 바깥 테두리를 한 번 더
  if (multi) {
    ctx.strokeStyle = action ? 'rgba(255,232,140,0.95)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(minX + 1, minY + 1, maxX - minX - 2, maxY - minY - 2);
  }
}

/** 1단계 — PC 마우스 커서가 올라간 칸을 테두리로 보여 줍니다(작업 가능 노랑 · 불가 회색). */
export function drawHover() {
  if (!G.hover.on || G.hideTarget || G.sleeping || FISHING.phase || modalOpen()) return;
  if (G.scene !== 'farm' && G.scene !== 'village') return;
  const hgx = G.hover.gx, hgy = G.hover.gy;
  if (hgx < 0 || hgy < 0 || hgx >= sceneW() || hgy >= sceneH()) return;
  const tg = targetTile();
  if (tg.gx === hgx && tg.gy === hgy) return;      // 도구 조준 칸은 이미 표시돼 있어요
  const f = tileOfFeet();
  if (hgx === f.gx && hgy === f.gy) return;         // 내가 서 있는 칸은 표시하지 않아요
  const reach = Math.abs(hgx - f.gx) + Math.abs(hgy - f.gy) <= 1;
  const ok = reach && hoverReady(hgx, hgy);
  const x = hgx * T, y = hgy * T;
  ctx.fillStyle = ok ? 'rgba(255,240,170,0.12)' : 'transparent';
  ctx.fillRect(x, y, T, T);
  ctx.strokeStyle = ok ? 'rgba(255,228,120,0.95)' : reach ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
}

function hoverReady(gx, gy) {
  if (G.scene === 'farm') {
    const k = key(gx, gy);
    if (OBS.has(k)) return true;        // 나무·잡초·돌은 도구만 맞으면 벨 수 있어요
    if (PLOT_MAP.has(k)) return true;   // 밭은 갈기·심기·물주기·수확 중 하나
    return tileReady({ gx, gy }, G.tool);
  }
  return tileReady({ gx, gy }, G.tool);
}

export function drawDust() {
  for (const d of G.dust) {
    ctx.fillStyle = `rgba(230,220,190,${0.5 * (1 - d.t / d.life)})`;
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 2);
  }
}

export function drawAmbient(minute) {
  const m = minute % 1440;
  let color = null, a = 0;
  if (m >= 360 && m < 450) { color = '#ff9a4a'; a = (450 - m) / 90 * 0.18; }
  else if (m >= 1020 && m < 1140) { color = '#ff8a3a'; a = (m - 1020) / 120 * 0.16; }
  else if (m >= 1140 && m < 1260) { color = '#2a3a8a'; a = (m - 1140) / 120 * 0.3; }
  else if (m >= 1260 || m < 360) { color = '#141e4a'; a = 0.42; }
  if (!color) return;
  ctx.fillStyle = color;
  ctx.globalAlpha = a;
  ctx.fillRect(0, 0, canvas.width, canvas.height);   // DPR 배율까지 덮도록 캔버스 크기 기준
  ctx.globalAlpha = 1;
}

// v20 2단계 — 지도 위쪽 여백: 카메라가 지도 밖(y<0)을 올려보면 먼 숲 그라데이션과 나무 실루엣으로 채웁니다.
function drawSkyline() {
  if (!isMap() || G.cam.y >= 0) return;
  const top = G.cam.y - 2;
  const left = G.cam.x - 2, w = VW / zoom + 4;
  const gr = ctx.createLinearGradient(0, top, 0, 0);
  gr.addColorStop(0, '#16281d');
  gr.addColorStop(0.55, '#223a29');
  gr.addColorStop(1, '#2f4b2a');
  ctx.fillStyle = gr;
  ctx.fillRect(left, top, w, -top + 4);
  ctx.fillStyle = '#1b3324';
  const step = 12;
  for (let x = Math.floor(left / step) * step; x < left + w; x += step) {
    const hh = 8 + ((x * 37) & 15);
    ctx.fillRect(x, -hh, step, hh);
    ctx.fillRect(x + 3, -hh - 4, 6, 5);
  }
}

export function render(t) {
  now = t;
  const minute = clockMinute();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  // v18 — 카메라는 setCamera 가 디바이스 픽셀 정수(camDev)로 한 번만 반올림해 둡니다.
  ctx.setTransform(zoom * DPR, 0, 0, zoom * DPR, -camDev.x, -camDev.y);
  drawSkyline();
  drawGround(t);
  drawTarget();
  drawTraces(t, minute);
  drawObjects();
  drawHover();
  drawFestival(t);
  drawStoryFx(t);
  drawBobber(t);
  drawFx();
  drawDust();
  drawRain(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawAmbient(minute);
  drawFishingUI(t);
}
