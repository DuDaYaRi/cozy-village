// 포근한 마을 v21 — 비 오는 날 연출(빗방울·촉촉한 색조)
// 날씨 값은 서버 상태(S.weather.today)를 그대로 씁니다. 클라이언트가 따로 추첨하지 않습니다.
import { G } from './core.js';
import { S } from './state.js';
import { VW, VH, zoom } from './view.js';
import { ctx } from './view.js';

const DROPS = 110;
let drops = [];
let wet = 0;          // 0(맑음) ~ 1(비) 부드러운 전환
let lastT = 0;

function spawn(drop, top) {
  const w = VW / zoom, h = VH / zoom;
  drop.x = G.cam.x + Math.random() * (w + 40) - 20;
  drop.y = top ? G.cam.y - Math.random() * 40 : G.cam.y - 20 + Math.random() * h;
  drop.v = 210 + Math.random() * 130;
  drop.len = 3 + Math.random() * 4;
  drop.a = 0.30 + Math.random() * 0.35;
  return drop;
}

/** 프레임마다 한 번 — 빗방울을 갱신하고 캔버스(월드 좌표계)에 그립니다. */
export function drawRain(t) {
  const on = S?.weather?.today === 'rain';
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
  lastT = t;
  wet += ((on ? 1 : 0) - wet) * Math.min(1, dt * 2.2);
  if (wet < 0.03) { drops.length = 0; return; }
  if (!drops.length) for (let i = 0; i < DROPS; i++) drops.push(spawn({}, false));
  const w = VW / zoom, h = VH / zoom;
  const below = G.cam.y + h + 20;
  for (const d of drops) {
    const prevY = d.y;
    d.y += d.v * dt;
    d.x += 26 * dt;                       // 살짝 비스듬한 빗줄기
    if (d.y > below) spawn(d, true);
    if (d.y - G.cam.y > h + 30 || d.x > G.cam.x + w + 30) { spawn(d, true); continue; }
    ctx.fillStyle = `rgba(182,212,240,${(d.a * wet).toFixed(3)})`;
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, Math.round(d.len));
    // 바닥에 닿는 순간의 작은 튐
    if (d.y - prevY > 0 && Math.random() < 0.04) {
      ctx.fillStyle = `rgba(200,225,250,${(0.35 * wet).toFixed(3)})`;
      ctx.fillRect(Math.round(d.x) - 1, Math.round(d.y), 3, 1);
    }
  }
  // 촉촉한 색조 — 화면 전체에 옅은 청회색을 얹습니다.
  ctx.fillStyle = `rgba(96,124,168,${(0.10 * wet).toFixed(3)})`;
  ctx.fillRect(G.cam.x - 4, G.cam.y - 4, w + 8, h + 8);
}

export const rainWet = () => wet;
