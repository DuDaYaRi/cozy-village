// 포근한 마을 — 입력: 키보드 · 캔버스 탭 · 조이스틱 · A 버튼
import { $, G, T } from './core.js';
import { CFG, S } from './state.js';
import { MQ, PORTRAIT_MQ, canvas, resize, dismissRotateHint, stepZoom, resetZoom, updateOrientationHint, zoom } from './view.js';
import { session } from './net.js';
import { sfx, toggleMute, unlockAudio } from './audio.js';
import { findPath, tileOfFeet } from './map.js';
import { clearKeys, joy, pressKey, releaseKey, screenToWorld } from './player.js';
import { action, anyAction, coopFeedback, currentSeedList, hereNow, interact, modalOpen, nearbyPeer, setTool, useTool } from './interact.js';
import { closeModal, itemName, openBag, openBin, openHelp, openInvite, openSeedPicker, openShop, paintModalIcons } from './modals.js';
import { TOOL_META, flashToolChip, showLevelUp, submitChat, toast, toggleChat } from './hud.js';
import { doPart, endScene, npcPart, sceneNext, sceneOpen } from './story.js';
import { FISHING, fishingPress, onLifeModalClick, openGiftPicker } from './life.js';
import { EMOTES, sendEmote } from './emotes.js';
import { sendGiftMsg } from './net.js';

// ── 이벤트 ──────────────────────────────────────────────
export function setupInput() {
  // v18 — e.key 대신 물리 키 자리(e.code)로 읽습니다. 한글 입력 상태에서는 W 가 'ㅈ'·'Process' 로 들어와
  // e.key 로는 이동이 안 되기 때문입니다. 방향키는 그대로, Shift 는 왼쪽·오른쪽을 따로 기억합니다.
  const KEY = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'shiftL', ShiftRight: 'shiftR',
  };
  // 사운드는 사용자 제스처 안에서만 켭니다(⑤). 첫 키·첫 터치에서 한 번.
  window.addEventListener('keydown', unlockAudio, { capture: true });
  window.addEventListener('pointerdown', unlockAudio, { capture: true });
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    // v19 — 장면 중에는 이동·도구 대신 넘기기(Space·E·Enter)와 건너뛰기(Esc)만 받습니다.
    if (sceneOpen()) {
      if (e.code === 'Space' || e.code === 'KeyE' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) sceneNext(); return; }
      if (e.key === 'Escape') { e.preventDefault(); endScene(false); return; }
      if (KEY[e.code]) { e.preventDefault(); return; }
      return;
    }
    if (KEY[e.code]) { pressKey(KEY[e.code]); e.preventDefault(); return; }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (!$('#intro').hidden) return;
      // 누르고 있으면 main 루프가 스윙이 끝날 때마다 이어서 씁니다(OS 키 반복은 무시).
      if (e.repeat) return;
      G.useHeld = true;
      useTool();
      return;
    }
    if (e.code === 'KeyE') { interact(); return; }
    // v20 — 줌은 +/− 키와 0(기본값). Ctrl+휠·핀치와 같은 배율을 씁니다.
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+') { if (stepZoom(1)) { sfx('ui'); flashToolChip(`화면 ${zoom}배`); } return; }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-') { if (stepZoom(-1)) { sfx('ui'); flashToolChip(`화면 ${zoom}배`); } return; }
    if (e.code === 'Digit0' || e.code === 'Numpad0') { resetZoom(); flashToolChip(`화면 ${zoom}배`); return; }
    const digit = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (digit) {
      const tool = Object.keys(TOOL_META)[Number(digit[1]) - 1];
      if (tool) setTool(tool);
      return;
    }
    if (e.key === 'Escape') { closeModal(); $('#morning').hidden = true; return; }
    if (e.key === 'Enter') {
      if (!$('#chatbar').hidden) { submitChat(); e.preventDefault(); return; }
    }
    if (e.code === 'KeyM') toggleMute();
    // v21 — 이모티콘 단축키 Z·X·C·V·B (채팅 입력 중에는 위에서 걸러집니다)
    const emoteKey = { KeyZ: 'heart', KeyX: 'hi', KeyC: 'wow', KeyV: 'star', KeyB: 'note' }[e.code];
    if (emoteKey) { e.preventDefault(); sendEmote(emoteKey); return; }
  });
  window.addEventListener('keyup', (e) => {
    if (KEY[e.code]) releaseKey(KEY[e.code]);
    if (e.code === 'Space' || e.key === ' ') { G.useHeld = false; G.fishHold = false; }
  });
  // 창 포커스를 잃으면 keyup 이 오지 않으므로 눌림 상태를 모두 지웁니다(돌아왔을 때 혼자 걷지 않게).
  const releaseAll = () => { clearKeys(); G.useHeld = false; G.fishHold = false; };
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  // 낚시 릴 — 누르고 있는 동안 막대가 올라갑니다
  window.addEventListener('pointerup', () => { G.fishHold = false; });
  window.addEventListener('pointercancel', () => { G.fishHold = false; });

  // 핫바 — 손가락이 닿는 즉시 반응 (click 지연 없이)
  const onHotbar = (e) => {
    const b = e.target.closest('[data-tool]');
    if (!b) return;
    e.preventDefault();
    setTool(b.dataset.tool);
    sfx('ui');
    if (b.dataset.tool === 'seeds') {
      const seeds = currentSeedList();
      if (seeds.length > 1) openSeedPicker((seed) => { G.seed = seed; toast(itemName(seed) + '을(를) 골랐어요'); });
      else if (seeds.length === 1) { G.seed = seeds[0]; toast(itemName(seeds[0]) + '을(를) 심어요'); }
      else toast('가방에 씨앗이 없어요. 잡화점에서 사요');
    }
  };
  const bar = $('#hotbar');
  bar.addEventListener('pointerdown', onHotbar);
  bar.addEventListener('contextmenu', (e) => e.preventDefault());

  // 모달 클릭
  $('#modal').addEventListener('click', async (e) => {
    if (e.target.id === 'modal') { closeModal(); return; }
    const close = e.target.closest('[data-close]');
    if (close) { closeModal(); return; }
    const copy = e.target.closest('[data-copy]');
    if (copy) { navigator.clipboard?.writeText(session.v); toast('초대 코드를 복사했어요'); return; }
    const tabBtn = e.target.closest('[data-shop-tab]');
    if (tabBtn) { openShop(tabBtn.dataset.shopTab); return; }
    const up = e.target.closest('[data-upgrade]');
    if (up) {
      const tool = up.dataset.upgrade;
      up.disabled = true;
      const res = await action('upgrade', { tool });
      if (res?.upgraded) {
        const to = res.upgraded.to;
        const g = (CFG.toolGrades || [])[to] || { name: '' };
        const lvl = CFG.toolLevels[tool][to] || {};
        showLevelUp(`${CFG.toolNames[tool]} ${g.name} 강화!`, `${lvl.label || ''} · 기력 ${lvl.stamina}`, 'tool');
        toast(`${CFG.toolNames[tool]}를 ${g.name}로 바꿨어요`);
        paintModalIcons();
      }
      openShop('tools');
      return;
    }
    const buy = e.target.closest('[data-buy]');
    if (buy) {
      const res = await action('buy', { item: buy.dataset.buy, qty: Number(buy.dataset.qty) });
      if (res?.ok) { sfx('ui'); toast('샀어요'); }
      openShop();
      return;
    }
    const ship = e.target.closest('[data-ship]');
    if (ship) {
      const res = await action('ship', { item: ship.dataset.ship, qty: Number(ship.dataset.qty) || 1 });
      if (res?.ok) { sfx('ui'); toast('출하 상자에 넣었어요'); }
      openBin();
      return;
    }
    // v21 — 친구에게 아이템 건네기
    const give = e.target.closest('[data-give]');
    if (give) {
      const peer = nearbyPeer(72);
      if (!peer) { toast('건넬 친구가 가까이 있어야 해요'); return; }
      const item = give.dataset.give;
      const res = await action('give', { to: peer.id, item, qty: 1, ...hereNow() });
      if (res?.gift) {
        sfx('pickup');
        toast(`${res.gift.name} 님에게 ${itemName(item)} 1개를 건넸어요`);
        sendGiftMsg(peer.id, item, 1);
        coopFeedback(res);
        openBag();
      }
      return;
    }
    const eat = e.target.closest('[data-eat]');
    if (eat) {
      const res = await action('eat', { item: eat.dataset.eat });
      if (res?.ok) { sfx('harvest'); toast('기력이 회복됐어요'); }
      openBag();
      return;
    }
    // v17 — 의뢰 · 회관 · 절임통 · 선물 · 가방 탭
    if (await onLifeModalClick(e)) return;
    const seed = e.target.closest('[data-seed]');
    if (seed) {
      G.seed = seed.dataset.seed;
      closeModal();
      const cb = openSeedPicker.cb;
      openSeedPicker.cb = null;
      if (cb) cb(seed.dataset.seed);
      return;
    }
  });
  $('#morning-ok').addEventListener('click', () => { $('#morning').hidden = true; });

  // 상단 버튼
  $('#mute-btn').addEventListener('click', toggleMute);
  setupEmoteBar();
  $('#help-btn').addEventListener('click', openHelp);
  $('#invite-btn').addEventListener('click', openInvite);
  $('#bag-btn').addEventListener('click', () => { if (S) openBag(); });
  $('#dlg-close').addEventListener('click', (e) => {
    e.stopPropagation();
    if (sceneOpen()) { endScene(false); return; }
    $('#dialogue').hidden = true;
  });
  // 장면 중 대화창 아무 곳이나 누르면 다음 줄
  $('#dialogue').addEventListener('click', (e) => {
    if (sceneOpen() && !e.target.closest('button')) sceneNext();
  });
  $('#dlg-story').addEventListener('click', async () => {
    const npc = $('#dialogue').dataset.npc;
    const job = npc ? npcPart(npc) : null;
    $('#dialogue').hidden = true;
    if (job) await doPart(job);
  });
  $('#dlg-gift').addEventListener('click', () => {
    const npc = $('#dialogue').dataset.npc;
    if (!npc) return;
    $('#dialogue').hidden = true;
    openGiftPicker(npc);
  });

  // 채팅
  $('#chat-fab').addEventListener('click', toggleChat);
  $('#chat-toggle').addEventListener('pointerdown', (e) => { e.preventDefault(); toggleChat(); });
  $('#chat-close').addEventListener('click', () => { $('#chatbar').hidden = true; $('#chat-input').blur(); });
  $('#chat-send').addEventListener('click', submitChat);
  $('#chat-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { submitChat(); e.preventDefault(); } });

  // 캔버스 클릭 / 터치 이동
  canvas.addEventListener('pointerdown', (e) => onCanvasTap(e));
  window.addEventListener('pointerup', () => { canvasTap = null; });

  setupJoystick();
  setupActionButton();
  setupWheel();
  setupPinch();
  setupCursor();
  window.addEventListener('resize', () => { resize(); updateOrientationHint(); });
  window.addEventListener('orientationchange', () => { setTimeout(() => { resize(); updateOrientationHint(); }, 150); });
  PORTRAIT_MQ.addEventListener?.('change', updateOrientationHint);
  $('#rotate-continue').addEventListener('click', () => {
    dismissRotateHint();
    toast('세로 화면으로 계속해요. 가로로 돌리면 더 넓게 보여요');
  });
  updateOrientationHint();
}

export let canvasTap = null;
export function onCanvasTap(e) {
  if (pinching) return;                       // 두 손가락(핀치) 중에는 걷기·도구를 막습니다
  if (sceneOpen()) { sceneNext(); return; }
  if (!S || modalOpen() || G.sleeping) return;
  if (FISHING.phase) { fishingPress(); return; }
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left), y = (e.clientY - rect.top);
  const w = screenToWorld(x, y);
  const gx = Math.floor(w.x / T), gy = Math.floor(w.y / T);
  const f = tileOfFeet();
  const dist = Math.abs(gx - f.gx) + Math.abs(gy - f.gy);
  if (dist <= 1) {
    // 앞 칸을 누르면 그 방향으로 돌아서 도구 사용
    const dx = gx - f.gx, dy = gy - f.gy;
    if (Math.abs(dx) > Math.abs(dy)) G.player.dir = dx > 0 ? 'right' : 'left';
    else if (dy !== 0) G.player.dir = dy > 0 ? 'down' : 'up';
    anyAction();
    return;
  }
  // 멀면 클릭한 곳으로 걸어갑니다.
  const path = findPath(f.gx, f.gy, gx, gy);
  if (path) G.walkPath = path.slice(0, 40);
  else toast('그쪽으로는 갈 수 없어요');
}

// ── v20 1단계 · 마우스 휠 도구 전환 · 핀치 줌 · PC 커서 조준 ────────────
const WHEEL_UNIT = 50;     // deltaY가 이만큼 쌓이면 한 칸
const WHEEL_GAP = 100;     // 연속 전환 최소 간격(ms) — 트랙패드 관성으로 휙휙 넘어가지 않게

export function chatOpen() {
  return !$('#chatbar').hidden || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
}

/** 핫바 8칸을 한 칸씩 순환합니다(휠 아래 = 오른쪽 칸, 위 = 왼쪽 칸). */
export function cycleTool(dir) {
  const list = Object.keys(TOOL_META);
  if (!list.length) return null;
  const i = list.indexOf(G.tool);
  const next = list[((i < 0 ? 0 : i) + (dir > 0 ? 1 : -1) + list.length) % list.length];
  if (next === G.tool) return next;
  setTool(next);
  sfx('ui');
  flashToolChip();
  return next;
}

function setupWheel() {
  let acc = 0, lastStep = 0, lastAt = 0, lastZoom = 0;
  canvas.addEventListener('wheel', (e) => {
    // Ctrl(맥은 ⌘)+휠 = 화면 배율. 브라우저 확대는 막습니다.
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const t = performance.now();
      if (t - lastZoom < 140) return;
      if (stepZoom(e.deltaY > 0 ? -1 : 1)) { lastZoom = t; sfx('ui'); flashToolChip(`화면 ${zoom}배`); }
      return;
    }
    if (modalOpen() || sceneOpen() || G.sleeping || FISHING.phase || chatOpen()) return;
    e.preventDefault();
    const t = performance.now();
    if (t - lastAt > 260) acc = 0;          // 잠깐 멈췄다 다시 굴리면 새로 셉니다
    lastAt = t;
    acc += e.deltaY;
    if (Math.abs(acc) < WHEEL_UNIT) return;
    if (t - lastStep < WHEEL_GAP) return;   // 쿨다운 — 한 번에 여러 칸이 휙 넘어가지 않게
    const dir = acc > 0 ? 1 : -1;
    acc = 0; lastStep = t;
    cycleTool(dir);
  }, { passive: false });
}

/** 두 손가락을 벌리면 확대, 오므리면 축소(한 번에 한 단계). */
let pinching = false;
function setupPinch() {
  const pts = new Map();
  let base = 0, cool = 0;
  const spread = () => {
    const [a, b] = [...pts.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const down = (e) => {
    if (e.pointerType === 'mouse') return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size >= 2) {
      pinching = true;
      G.walkPath = [];               // 첫 손가락이 시작한 걷기를 멈춥니다
      base = spread();
    }
  };
  const move = (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size < 2 || !base) return;
    const d = spread();
    const t = performance.now();
    if (t < cool) { base = d; return; }
    if (d > base * 1.3) {
      if (stepZoom(1)) { cool = t + 240; sfx('ui'); flashToolChip(`화면 ${zoom}배`); }
      base = d;
    } else if (d < base * 0.77) {
      if (stepZoom(-1)) { cool = t + 240; sfx('ui'); flashToolChip(`화면 ${zoom}배`); }
      base = d;
    }
  };
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) base = 0;
    if (!pts.size) setTimeout(() => { pinching = false; }, 30);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

/** PC 마우스가 가리키는 칸은 G.hover 에 적습니다(render.drawHover). 터치 기기에서는 꺼 둡니다. */
function setupCursor() {
  if (MQ.matches) return;
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    G.hover.gx = Math.floor(w.x / T);
    G.hover.gy = Math.floor(w.y / T);
    G.hover.on = true;
  });
  canvas.addEventListener('pointerleave', () => { G.hover.on = false; });
}

export function setupJoystick() {
  const zone = $('#joy-zone');
  const stick = $('#stick');
  const base = $('#joystick');
  let id = null, cx = 0, cy = 0;
  const radius = () => Math.max(30, base.offsetWidth / 2 - 12);
  const DEAD = 0.16;
  const start = (e) => {
    id = e.pointerId;
    const r = base.getBoundingClientRect();
    cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    joy.active = true;
    move(e);
  };
  const move = (e) => {
    if (id !== e.pointerId) return;
    const R = radius();
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const nx = dx / R, ny = dy / R;
    const mag = Math.hypot(nx, ny);
    // 손가락이 살짝 닿기만 해도 캐릭터가 흔들리지 않도록 데드존
    if (mag < DEAD) { joy.x = 0; joy.y = 0; }
    else {
      const k = (mag - DEAD) / (1 - DEAD) / mag;
      joy.x = nx * k; joy.y = ny * k;
    }
    G.walkPath = [];
  };
  const end = (e) => {
    if (id !== e.pointerId) return;
    id = null; joy.active = false; joy.x = 0; joy.y = 0;
    stick.style.transform = 'translate(-50%, -50%)';
  };
  base.addEventListener('pointerdown', (e) => { e.preventDefault(); base.setPointerCapture(e.pointerId); start(e); });
  base.addEventListener('pointermove', move);
  base.addEventListener('pointerup', end);
  base.addEventListener('pointercancel', end);
  zone.addEventListener('pointerdown', (e) => {
    // 왼쪽 아래 빈 곳을 누르면 조이스틱이 그 자리로 옵니다
    const r = base.getBoundingClientRect();
    base.style.left = `${Math.max(10, Math.min(window.innerWidth * 0.46 - r.width / 2, e.clientX - r.width / 2))}px`;
    base.style.bottom = `${Math.max(70, Math.min(window.innerHeight - r.height, window.innerHeight - e.clientY - r.height / 2))}px`;
    e.preventDefault();
    base.setPointerCapture(e.pointerId);
    start(e);
  });
}

const EMOTE_GLYPH = { heart: '❤️', hi: '👋', wow: '❗', star: '⭐', note: '♪' };

/** v21 — 모바일 🙂 버튼으로 여는 이모티콘 5칸. PC 는 Z·X·C·V·B. */
function setupEmoteBar() {
  const bar = $('#emote-bar');
  if (!bar) return;
  bar.innerHTML = EMOTES.map((e) =>
    `<button type="button" data-emote="${e.id}" title="${e.tip}" aria-label="${e.name} · ${e.tip}">${EMOTE_GLYPH[e.id] || '•'}</button>`).join('');
  bar.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-emote]');
    if (!b) return;
    sendEmote(b.dataset.emote);
    bar.hidden = true;
  });
  const btn = $('#emote-btn');
  if (btn) {
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      bar.hidden = !bar.hidden;
      sfx('ui');
    });
  }
}

export function setupActionButton() {
  const btn = $('#action-btn');  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { btn.setPointerCapture(e.pointerId); } catch { /* noop */ }
    sfx('ui');
    if (sceneOpen()) { sceneNext(); return; }
    anyAction();
    // 도구를 휘둘렀다면 누르고 있는 동안 계속 씁니다(문·대화·상자를 열었을 땐 반복하지 않음).
    G.useHeld = G.swing > 0;
  });
  const release = () => { G.useHeld = false; G.fishHold = false; };
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', release);
}
