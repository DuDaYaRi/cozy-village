// 포근한 마을 — 공용 상수·도우미와 게임 런타임 상태(G)·시계(CLK) — 다른 모듈을 가져오지 않는 맨 아래 모듈

export const T = 16;
export const $ = (s) => document.querySelector(s);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export const IS_MOBILE = matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;

export const G = {
  scene: 'farm',          // 'farm' | 'village' | 'house:N' (v17 두 지도)
  player: { x: 120, y: 156, dir: 'down', moving: false, anim: 0 },
  cam: { x: 0, y: 0, init: false },
  tool: 'hoe',
  seed: 'seed-turnip',
  swing: 0,
  swingDur: 0.34,
  swingTool: null,
  swingDir: 'down',
  swingHitAt: 0,
  impactAt: 0,
  fx: [],
  peers: new Map(),
  npcs: [],
  walkPath: [],
  target: { gx: 0, gy: 0 },
  hover: { on: false, gx: 0, gy: 0 },   // PC 마우스가 가리키는 칸(1단계 커서 조준)
  chat: [],
  dust: [],
  lastStepAt: 0,
  sleeping: false,
  dream: false,
  blockedPopupAt: 0,
};

// ── v12 도구별 스윙 ────────────────────────────────────────
//  kind: chop(내려치기) · pour(물 붓기) · sweep(베기) · toss(뿌리기) · grab(수확)
export const SWING = {
  hoe:     { dur: 0.44, kind: 'chop',  hit: 0.52 },
  water:   { dur: 0.58, kind: 'pour',  hit: 0.46 },
  axe:     { dur: 0.46, kind: 'chop',  hit: 0.54 },
  pickaxe: { dur: 0.50, kind: 'chop',  hit: 0.56 },
  scythe:  { dur: 0.38, kind: 'sweep', hit: 0.48 },
  seeds:   { dur: 0.32, kind: 'toss',  hit: 0.40 },
  hand:    { dur: 0.30, kind: 'grab',  hit: 0.44 },
  rod:     { dur: 0.50, kind: 'toss',  hit: 0.50 },
};
export const swingOf = (tool) => SWING[tool] || SWING.hoe;

export const CLK = { day: 1, minuteAt: 360, at: 0, running: false, synced: false };
