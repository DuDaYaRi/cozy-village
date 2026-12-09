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
