// 포근한 마을 — 캔버스·확대 배율·화면 크기와 세로 화면 안내
import { $, IS_MOBILE, T, clamp } from './core.js';

export const PORTRAIT_MQ = matchMedia('(orientation: portrait)');
export let rotateDismissed = false;

// 세로로 열면 가로로 돌리라는 안내를 띄웁니다 (급하면 '세로로 계속'으로 넘길 수 있어요)
export function updateOrientationHint() {
  const el = document.getElementById('rotate-hint');
  if (!el) return;
  const need = IS_MOBILE && PORTRAIT_MQ.matches && !rotateDismissed;
  el.hidden = !need;
}
/** '세로로 계속'을 누르면 이번 접속 동안 안내를 다시 띄우지 않습니다. */
export function dismissRotateHint() {
  rotateDismissed = true;
  updateOrientationHint();
}

// ── v20 · 1단계 화각 ─────────────────────────────────────
// 목표 화각은 가로 24칸·세로 12~14칸입니다. 줌은 도트가 뭉개지지 않게 **정수배만** 쓰고 2~4 사이로 둡니다.
//   1440×860 → 줌 4 (22.5×13.4칸) · 1920×1080 → 줌 4 (30×16.9칸) · 1280×720 → 줌 3 (26.7×15칸)
//   아이폰 가로 844×390 → 줌 2 (26.4×12.2칸)
export const ZOOM_MIN = 2, ZOOM_MAX = 4;
export let zoom = 4;
/** 사용자가 휠·핀치·+/- 로 줌을 직접 고르면 창 크기가 바뀌어도 그 값을 지킵니다. */
let zoomPinned = false;

/** 화면에 맞는 기본 줌 — 가로 24칸, 세로 13칸을 기준으로 가장 가까운 정수배. */
export function fitZoom() {
  const byW = Math.round(VW / (T * 24));
  const byH = Math.floor(VH / (T * 13));
  return clamp(Math.min(byW, byH), ZOOM_MIN, ZOOM_MAX);
}

/** 지금 보이는 칸 수(디버그·검수용). */
export const viewTiles = () => ({ w: VW / (T * zoom), h: VH / (T * zoom) });

/** 줌 한 단계 바꿉니다. 바뀌면 새 배율을, 이미 끝이면 0을 돌려줍니다. */
export function stepZoom(dir) {
  const next = clamp(zoom + Math.sign(dir || 0), ZOOM_MIN, ZOOM_MAX);
  if (next === zoom) return 0;
  zoom = next;
  zoomPinned = true;
  return zoom;
}
/** 줌을 처음 상태(화면 크기에 맞춘 기본값)로 되돌립니다. */
export function resetZoom() {
  zoomPinned = false;
  zoom = fitZoom();
  return zoom;
}

export let VW = window.innerWidth, VH = window.innerHeight, DPR = Math.min(2, window.devicePixelRatio || 1);
export const MQ = matchMedia('(pointer: coarse)');

// ── 렌더 ────────────────────────────────────────────────
export const canvas = $('#game');
export const ctx = canvas.getContext('2d');

// ── v18 · 디바이스 픽셀 격자 ────────────────────────────
// 월드 좌표 1px = 화면 zoom×DPR 디바이스 픽셀(s). 카메라는 프레임마다 디바이스 픽셀 정수로 한 번만 반올림하고,
// 움직이는 것(캐릭터·그림자·도구)은 snap() 으로 같은 1/s 격자에 놓습니다.
// 그래서 카메라와 캐릭터를 따로 반올림하던 v17 의 1px 떨림(±zoom 화면 픽셀)이 없어집니다.
export const camDev = { x: 0, y: 0 };
export const devScale = () => zoom * DPR;
/** 월드 좌표를 디바이스 픽셀 격자(1/s 월드 px)에 맞춥니다. */
export function snap(v) { const s = devScale(); return Math.round(v * s) / s; }
/** 카메라 왼쪽 위(월드 좌표)를 디바이스 픽셀 정수로 정합니다. render·이름표·팝업·탭이 모두 이 값을 씁니다. */
export function setCamDev(wx, wy) { const s = devScale(); camDev.x = Math.round(wx * s); camDev.y = Math.round(wy * s); }
/** 월드 → 화면(CSS px). 캔버스에 그려지는 자리와 같은 반올림입니다. */
export function toScreen(wx, wy) {
  const s = devScale();
  return { x: (Math.round(wx * s) - camDev.x) / DPR, y: (Math.round(wy * s) - camDev.y) / DPR };
}
/** 화면(CSS px) → 월드. */
export function toWorld(sx, sy) {
  const s = devScale();
  return { x: (sx * DPR + camDev.x) / s, y: (sy * DPR + camDev.y) / s };
}

export function resize() {
  VW = window.innerWidth; VH = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(VW * DPR);
  canvas.height = Math.floor(VH * DPR);
  zoom = zoomPinned ? clamp(zoom, ZOOM_MIN, ZOOM_MAX) : fitZoom();
  ctx.imageSmoothingEnabled = false;
}
