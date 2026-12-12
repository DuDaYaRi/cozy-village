// 포근한 마을 — 메인 루프와 시작(입장 화면 → 게임)
import { $, G, IS_MOBILE } from './core.js';
import { CFG, CHARS, S, applyState, loadConfig } from './state.js';
import { resize } from './view.js';
import { api, applyClock, clearSession, connectWS, refreshStateSoon, saveSession, restoreSession, sendPos } from './net.js';
import { muted, sfx, startBgm } from './audio.js';
import { updateNPCs } from './npc.js';
import { movePlayer, setCamera, updateDust } from './player.js';
import { updateFx } from './fx.js';
import { render } from './render.js';
import { SWING_CHAIN_AT, currentSeedList, modalOpen, tickToolInput } from './interact.js';
import { swingProgress } from './actors.js';
import { TOOL_META, buildHotbar, renderHUD, tickHud, toast } from './hud.js';
import { setupInput } from './input.js';
import { installDebugHooks } from './debug.js';
import { FISHING, updateFishing } from './life.js';
import { showPlaceBanner, tickStory } from './story.js';

// ── 메인 루프 ───────────────────────────────────────────
let last = performance.now();
let clockAt = 0;
let lastSentMoving = false, lastSentSwing = false;
let peerGhostAt = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (S) {
    // 도구를 휘두르는 동안은 제자리에서(타격이 미끄러지지 않게) — 스윙 끝무렵부터 다시 움직입니다.
    const swingLock = G.swing > 0 && swingProgress() < SWING_CHAIN_AT;
    updateFishing(dt);
    if (!G.sleeping && !modalOpen() && !G.poseLock && !swingLock && !FISHING.phase && !G.warping) movePlayer(dt);
    else if (!G.poseLock) { G.player.moving = false; G.stepFrame = -1; } // v18 ④ 멈춘 동안 걷기 위상 고정
    updateNPCs(dt);
    updateDust(dt);
    updateFx(dt);
    // v18 ⑤ 히트스톱 — 타격 순간 50ms 동안 스윙 진행을 멈춥니다(G.hitStopUntil, fx.js hitFeel).
    const hitStop = performance.now() < (G.hitStopUntil || 0);
    if (G.swing > 0 && !G.freezeSwing && !hitStop) G.swing = Math.max(0, G.swing - dt);
    if (G.pending && performance.now() >= G.pending.at) {
      const job = G.pending;
      G.pending = null;
      try { job.fn(); } catch (e) { /* noop */ }
    }
    tickToolInput();
    tickStory();
    setCamera(dt);
    render(t);
    tickHud();
    // v18 ④ 친구 화면 위치 — 걷는 동안 10Hz(sendPos 안의 100ms 제한), 멈추거나 휘두르기 시작하는 순간 바로 한 번,
    // 가만히 있을 땐 예전처럼 0.9초마다 한 번만 보냅니다. 서버 syncClock 의 저장은 5초 제한이라(hub.js persist) 부담이 없습니다.
    const moving = G.player.moving, swinging = G.swing > 0;
    if (moving !== lastSentMoving || (swinging && !lastSentSwing)) { sendPos(true); clockAt = t; }
    else if (moving) sendPos();
    lastSentMoving = moving; lastSentSwing = swinging;
    if (t - clockAt > 900) {
      clockAt = t;
      sendPos();
    }
    if (t - peerGhostAt > 900) {
      peerGhostAt = t;
      for (const [id, p] of G.peers) if (!p.online) G.peers.delete(id);
    }
  }
  requestAnimationFrame(loop);
}


function drawPreviews() {
  for (const c of document.querySelectorAll('.char-prev')) {
    const set = CHARS[c.dataset.char];
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(set.down[0], 16, 24, 32, 56, 0, 0, 32, 56);
  }
}

let entry = { tab: 'create', char: 'boy', shirt: 'blue' };
const PRESET = { boy: '유준', girl: '지은' };

function setupEntry() {
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    entry.tab = b.dataset.tab;
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === b));
    $('#code-field').hidden = entry.tab !== 'join';
    $('#entry-hint').textContent = entry.tab === 'join'
      ? '친구에게 받은 5글자 초대 코드를 넣어 주세요.'
      : '새 마을을 만들면 초대 코드가 생겨요. 친구와 코드를 나누면 같은 농장을 함께 가꿔요.';
    sfx('ui');
  }));
  document.querySelectorAll('#char-pick .pick').forEach((b) => b.addEventListener('click', () => {
    const prev = PRESET[entry.char];
    entry.char = b.dataset.char;
    entry.shirt = entry.char === 'girl' ? 'peach' : 'blue';
    document.querySelectorAll('#char-pick .pick').forEach((x) => x.classList.toggle('on', x === b));
    const nameEl = $('#name-input');
    if (!nameEl.value.trim() || nameEl.value.trim() === prev) nameEl.value = PRESET[entry.char];
    sfx('ui');
  }));
  $('#entry-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#name-input').value.trim();
    if (!name) return;
    $('#enter-btn').disabled = true;
    $('#enter-btn').textContent = '들어가는 중…';
    try {
      let res;
      if (entry.tab === 'create') {
        res = await api('/api/village/create', { body: { name, character: entry.char, shirt: entry.shirt } });
      } else {
        const code = $('#code-input').value.trim().toUpperCase();
        if (code.length < 4) { toast('초대 코드를 확인해 주세요'); throw new Error('code'); }
        res = await api('/api/village/join', { body: { code, name, character: entry.char, shirt: entry.shirt } });
      }
      if (!res.ok) { toast(res.message || '들어가지 못했어요'); throw new Error(res.error); }
      saveSession({ v: res.code, p: res.playerId, t: res.token });
      applyState(res.state);
      G.player.lookKey = res.state.me.character === 'girl' ? 'girl' : 'boy';
      startGame();
    } catch (err) {
      if (err.message !== 'code') toast(err.message === 'network' ? '연결을 확인해 주세요' : '');
    } finally {
      $('#enter-btn').disabled = false;
      $('#enter-btn').textContent = '마을로 들어가기';
    }
  });
}

function startGame() {
  $('#intro').hidden = true;
  $('#hud').hidden = false;
  $('#mobile-pad').hidden = !IS_MOBILE;
  $('#mute-btn').textContent = muted ? '✕' : '♪';
  const savedTool = localStorage.getItem('cozy-v6-tool');
  if (savedTool && TOOL_META[savedTool]) G.tool = savedTool;
  const seeds = currentSeedList();
  if (seeds.length) G.seed = seeds[0];
  const spawn = S.me.slot === 1 ? CFG.spawn2 : CFG.spawn;
  G.player.x = spawn.x; G.player.y = spawn.y;
  G.player.lookKey = S.me.character === 'girl' ? 'girl' : 'boy';
  G.player.placed = true;
  G.scene = 'farm';
  G.cam.init = false;
  buildHotbar();
  renderHUD();
  resize();
  connectWS();
  startBgm();   // v21 — 첫 제스처 뒤부터 잔잔한 BGM 이 흐릅니다.
  setTimeout(() => showPlaceBanner(G.scene), 400);   // v19 — 접속 직후 한 번
  clearInterval(startGame.clock);
  startGame.clock = setInterval(async () => {
    try {
      const c = await api('/api/clock');
      if (c && c.day) applyClock(c);
    } catch { /* noop */ }
  }, 12000);
  fetchStateLoop();
}

function fetchStateLoop() {
  clearInterval(fetchStateLoop.t);
  fetchStateLoop.t = setInterval(refreshStateSoon, 15000);
}

async function boot() {
  await loadConfig();
  drawPreviews();
  setupEntry();
  setupInput();
  resize();
  const saved = localStorage.getItem('cozy-v6-session');
  if (saved) {
    try {
      restoreSession(JSON.parse(saved));
      const st = await api('/api/state');
      if (st.ok) {
        applyState(st);
        startGame();
      } else {
        clearSession();
      }
    } catch { clearSession(); }
  }
  requestAnimationFrame((t) => { last = t; loop(t); });

  installDebugHooks();
}

boot();
