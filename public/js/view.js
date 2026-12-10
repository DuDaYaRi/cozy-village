// 포근한 마을 — 캔버스·확대 배율·화면 크기와 세로 화면 안내
import { $, IS_MOBILE, T } from './core.js';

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
export let zoom = 3;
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
  const target = Math.max(2, Math.round(VW / (T * 17)));
  const fitV = Math.max(2, Math.floor(VH / (T * 9)));
  zoom = Math.max(2, Math.min(6, Math.min(target, fitV)));
  ctx.imageSmoothingEnabled = false;
}
