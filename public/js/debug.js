// 포근한 마을 — 테스트·디버그 훅 (window.__game). E2E 테스트가 이 객체로 게임을 조작합니다.
import { CLK, G, SWING, T, swingOf } from './core.js';
import { CFG, CHARS, CROP_ART, ICONS, OBJS, OBS, S, TILES, applyState } from './state.js';
import { camDev, toScreen, zoom } from './view.js';
import { api, applyClock, clockMinute, sendPos } from './net.js';
import { FOOT, canStand, findPath, sceneGround, solidAt, targetTile, tileOfFeet } from './map.js';
import { joy, snapJoy, surfaceAt } from './player.js';
import { audioState } from './audio.js';
import * as AUDIO from './audio.js';
import { traceList } from './traces.js';
import { rainWet } from './weatherfx.js';
import { edgeComposite } from './ground.js';
import { CHAR_H, CHAR_W, occBoxes, occlusion, swingProgress } from './actors.js';
import { impactFx } from './fx.js';
import { render } from './render.js';
import { areaShape, areaTiles, toolLevel } from './tools.js';
import { action, anyAction, frontTiles, interact, npcNear, restSpotNear, setTool, showDialogue, useTool } from './interact.js';
import { countUp, enterHouse, showMorning, trySleep } from './days.js';
import { itemName, openBag, openBin, openShop } from './modals.js';
import { showLevelUp } from './hud.js';
import * as LIFE from './life.js';
import { waterAhead } from './interact.js';
import * as STORY from './story.js';
import * as STATE from './state.js';

/** 브라우저 콘솔과 Playwright 테스트에서 쓰는 window.__game 을 답니다. */
export function installDebugHooks() {
  window.__game = {
    G, CFG, CLK, get cfg() { return CFG; },
    get state() { return S; },
    get npcs() { return G.npcs; },
    story: STORY, showDialogue, npcNear,   // v19 — 장면 재생기 · 배너 · 초상화
    get portraits() { return STATE.PORTRAITS; },
    get peers() { return [...G.peers.values()]; },
    get chars() { return CHARS; },
    get zoom() { return zoom; },
    get cam() { return G.cam; },
    charSize: { w: CHAR_W, h: CHAR_H },
    clockMinute, tileOfFeet, targetTile, findPath,
    setTool, useTool, interact, anyAction, openShop, openBin, openBag, trySleep,
    openShopTab: (t) => openShop(t),
    areaTiles, areaShape, toolLevel, frontTiles, swingProgress,
    get swing() { return { active: G.swing > 0, prog: swingProgress(), tool: G.swingTool, dir: G.swingDir, dur: G.swingDur }; },
    get fx() { return G.fx.length; },
    showMorning, showLevelUp, countUp, impactFx,
    upgrade: (tool) => action('upgrade', { tool }),
    setSwing(tool, dir, prog = 0.5, freeze = true) {
      const spec = swingOf(tool);
      G.swingTool = tool; G.swingDir = dir; G.player.dir = dir;
      G.swingDur = spec.dur;
      G.swing = spec.dur * (1 - prog);
      G.freezeSwing = freeze;
    },
    clearSwing() { G.swing = 0; G.freezeSwing = false; },
    swingTable: SWING,
    teleport(x, y) { G.player.x = x; G.player.y = y; G.walkPath = []; G.cam.init = false; sendPos(true); },
    teleportTile(gx, gy) { G.player.x = gx * T + 8; G.player.y = gy * T + 12; G.walkPath = []; G.cam.init = false; sendPos(true); },
    face(dir) { G.player.dir = dir; },
    pose(dir, frame) {
      G.poseLock = true;
      G.hideTarget = true;
      G.player.dir = dir;
      G.player.moving = true;
      G.player.anim = frame + 0.2;
      G.walkPath = [];
    },
    unpose() { G.poseLock = false; G.hideTarget = false; G.player.moving = false; },
    act: (type, payload) => action(type, payload),
    __edge: (gx, gy) => edgeComposite(gx, gy, sceneGround()[gy][gx]),
    refresh: async () => { const st = await api('/api/state'); if (st.ok) applyState(st); return st; },
    setClock: async (minute, day) => {
      const res = await api('/api/debug/clock', { body: { minute, day } });
      if (res.clock) applyClock(res.clock);
      return res;
    },
    joinHouse(slot) { enterHouse(slot); },
    // v17 — 두 지도 · 회관 · 낚시
    goScene: LIFE.goScene, openBoard: LIFE.openBoard, openHall: LIFE.openHall, openJar: LIFE.openJar,
    openGiftPicker: LIFE.openGiftPicker, showEnding: LIFE.showEnding, waterAhead,
    get fishing() { return { ...LIFE.FISHING }; },
    fishingPress: LIFE.fishingPress, beginReel: LIFE.beginReel,
    fishNearlyWon() { if (LIFE.FISHING.phase === 'reel') LIFE.FISHING.progress = 0.995; },
    biteNow() { if (LIFE.FISHING.phase === 'wait') LIFE.FISHING.biteAt = 0; },
    setFishHold(v) { G.fishHold = !!v; },
    sleep: trySleep,
    scene(s) { G.scene = s; G.cam.init = false; },
    renderNow: () => render(performance.now()),
    itemName,
    get OBS() { return OBS; },
    // v18 조작감 테스트용 (tests/feel-v18.mjs)
    canStand, solidAt, FOOT, snapJoy, surfaceAt, audioState, toScreen,
    get camDev() { return { ...camDev }; },
    setJoy(x, y) { joy.active = !!(x || y); joy.x = x; joy.y = y; G.walkPath = []; },
    get tile() { return T; },
    get TILES() { return TILES; },
    get OBJS() { return OBJS; },
    get ICONS() { return ICONS; },
    get CROP_ART() { return CROP_ART; },
    get CHARS() { return CHARS; },
    // v19 즉시 획득 테스트용 (tests/instant-items.mjs)
    get net() { return { seq: G.actSeq || 0, inflight: G.inflight || 0, staleDropped: G.staleDropped || 0, lastPickupMs: G.lastPickupMs }; },
    get ghosts() { return (G.ghosts || []).map((g) => ({ ...g })); },
    get cropHold() { return (G.cropHold || []).map((h) => ({ ...h })); },
    // v20 2단계 · 구조물 뒤 반투명 검수용 (tests/v20-stage2-e2e.mjs)
    occl: () => occlusion(),
    get occlBoxes() { return occBoxes.map((b) => ({ ...b })); },
    get camLook() { return G.cam.look || 0; },
    get goals() {
      const el = document.getElementById('goals');
      return {
        hidden: !!el?.hidden,
        title: document.getElementById('goals-title')?.textContent || '',
        items: [...(document.querySelectorAll('#goals-list li') || [])].map((li) => ({
          text: li.textContent.replace('✓', '').replace('○', '').trim(), done: li.classList.contains('done'),
        })),
      };
    },
    restSpotNear,
    // v21 3단계 검수용
    get emotion() { return G.myEmote ? { ...G.myEmote } : null; },
    get weather() { return S?.weather || null; },
    get traces() { return traceList(); },
    get traceSlots() { return CFG.traceSlots || []; },
    bgmState: AUDIO.bgmState,
    moodFor: AUDIO.moodFor,
    setRain: AUDIO.setRain,
    get coopFx() { return (G.coopFx || []).length; },
    rainWet,
  };
}
