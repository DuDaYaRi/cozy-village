// 포근한 마을 — 서버 설정(CFG)·그림 에셋·서버 상태(S)를 들고, 받아 온 상태를 반영합니다
import * as ART from '../art.js';
import { G } from './core.js';
import { buildCollision, canStand, isMap, key, nearestFree, obstaclesMap } from './map.js';
import { initNPCs } from './npc.js';
import { renderHUD, showLevelUp } from './hud.js';
import { setRain } from './audio.js';
import { maybeShowEnding, onHallFinished } from './life.js';
import { onStoryState } from './story.js';

export let CFG = null;
export let TILES, DECOR = [], OBJS, CHARS, ICONS, CROP_ART;
export let PORTRAITS = {}, STORY_OBJS = {};   // v19 — 그림이 들어오기 전엔 빈 객체(초상화 숨김 · 기존 그림 대체)
export let S = null;              // 서버 상태
export let PLOT_MAP = new Map();

export let OBS = new Map();

/**
 * 서버 응답을 기다리지 않고 화면에 먼저 반영합니다(즉시 반응).
 * mutate(S) 로 상태를 고친 뒤 장애물·밭 지도를 다시 만듭니다.
 * 서버 응답이 오면 applyState 가 진짜 값으로 덮고, 실패하면 새로 받아 되돌립니다.
 */
export function predict(mutate) {
  if (!S) return;
  mutate(S);
  OBS = obstaclesMap();
  PLOT_MAP = new Map(S.plots.map((p) => [key(p.gx, p.gy), p]));
  renderHUD();
}

export function applyState(st) {
  const prev = S;
  S = st;
  // v21 — 날씨는 서버가 계산해 내려 줍니다. 비가 오면 빗소리도 같이 켜고 끕니다.
  try { setRain(st.weather?.today === 'rain'); } catch { /* noop */ }
  OBS = obstaclesMap();
  PLOT_MAP = new Map(st.plots.map((p) => [key(p.gx, p.gy), p]));
  if (!G.player.placed) {
    const spawn = st.me.slot === 1 ? CFG.spawn2 : CFG.spawn;
    G.player.x = spawn.x; G.player.y = spawn.y;
    G.player.placed = true;
  }
  // v22 — 지도가 넓어져 건물·강 자리가 바뀌었습니다. 예전 자리에 그대로 서 있으면 가까운 빈 칸으로 옮깁니다.
  if (isMap(G.scene) && !canStand(G.player.x, G.player.y)) {
    const p = nearestFree(G.player.x, G.player.y);
    G.player.x = p.x; G.player.y = p.y;
  }
  // 농사 레벨업 축하 배너 (처음 상태를 받을 때는 띄우지 않습니다)
  const nowLv = st.me?.farming?.level ?? 0;
  if (G.stateReady && prev && nowLv > (prev.me?.farming?.level ?? 0)) {
    const reward = (CFG.farming.rewards[nowLv - 1] || {}).text || '';
    showLevelUp(`농사 Lv.${nowLv}`, reward);
  }
  // 회관 단계가 올라갔으면 (친구가 채운 경우 포함) 축하
  const hallNow = st.life?.hall?.stage ?? 0;
  const hallPrev = prev?.life?.hall?.stage ?? hallNow;
  if (G.stateReady && hallNow > hallPrev && !G.hallShown?.[hallNow]) {
    const def = CFG.hallStages[hallNow - 1];
    if (def) onHallFinished({ stage: hallNow, name: def.name, unlockText: def.unlockText, effect: def.effect, ending: hallNow >= 5 });
  }
  onStoryState(G.stateReady ? prev : null);   // v19 — 완료 보상 알림은 첫 상태에서도
  G.stateReady = true;
  renderHUD();
  maybeShowEnding();
}

// ── 시작 ────────────────────────────────────────────────
export async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  CFG = data.config;
  TILES = await ART.buildTiles();
  DECOR = await ART.buildDecor();
  OBJS = await ART.buildObjects();
  CHARS = await ART.buildChars();
  ICONS = await ART.buildIcons();
  CROP_ART = await ART.buildCrops(CFG.crops);
  PORTRAITS = await ART.buildPortraits();
  STORY_OBJS = await ART.buildStoryObjects();

  buildCollision();
  initNPCs();
}
