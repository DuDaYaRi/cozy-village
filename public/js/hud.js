// 포근한 마을 — HUD: 핫바 · 상단 정보 · 레벨업 배너 · 이름표 · 토스트 · 채팅
import { $, CLK, G, IS_MOBILE, T } from './core.js';
import { CFG, ICONS, S } from './state.js';
import { toScreen } from './view.js';
import { clockMinute, ws } from './net.js';
import { moodFor, setBgmMood, sfx } from './audio.js';
import { isMap, mapOf, sceneOfPeer, tileOfFeet } from './map.js';
import { toolLevel } from './tools.js';
import { binNear, boardNear, inFarmTile, jarAhead, nearPoint } from './interact.js';
import { storyLabels, villagerVisible } from './story.js';

// ── HUD ─────────────────────────────────────────────────
export const TOOL_META = {
  hoe: { name: '괭이', icon: 'hoe' },
  water: { name: '물', icon: 'water' },
  axe: { name: '도끼', icon: 'axe' },
  pickaxe: { name: '곡괭이', icon: 'pickaxe' },
  scythe: { name: '낫', icon: 'scythe' },
  seeds: { name: '씨앗', icon: 'seeds' },
  hand: { name: '손', icon: 'hand' },
  rod: { name: '낚싯대', icon: 'rod' },
};

export function buildHotbar() {
  const bar = $('#hotbar');
  bar.innerHTML = Object.entries(TOOL_META).map(([id, m], i) => `
    <button class="slot ${id === G.tool ? 'on' : ''}" data-tool="${id}">
      <canvas width="32" height="32" data-icon="${m.icon}"></canvas>
      <em>${m.name}</em><i>${i + 1}</i>
    </button>`).join('');
  for (const c of bar.querySelectorAll('canvas')) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (ICONS[c.dataset.icon]) g.drawImage(ICONS[c.dataset.icon], 0, 0, 32, 32);
  }
}

export function renderHUD() {
  if (!S) return;
  for (const b of document.querySelectorAll('#hotbar .slot')) {
    const on = b.dataset.tool === G.tool;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (b.dataset.tool === 'hoe' || b.dataset.tool === 'water') {
      const lv = toolLevel(b.dataset.tool);
      const g = (CFG.toolGrades || [])[lv];
      b.classList.toggle('upgraded', lv > 0);
      b.style.setProperty('--grade', g ? g.color : '#8a6a44');
      b.dataset.grade = g ? g.name : '';
    }
  }
  const toolChip = $('#tool-chip');
  if (toolChip) {
    const nm = (TOOL_META[G.tool] || {}).name || '';
    const lv = (G.tool === 'hoe' || G.tool === 'water') ? toolLevel(G.tool) : 0;
    const g = (CFG.toolGrades || [])[lv];
    toolChip.innerHTML = `<b>${nm}</b>${lv > 0 ? ` · ${g.name}` : ''}`;
  }
  renderFarmChip();
  // 씨앗 개수 표시
  const seedSlot = document.querySelector('#hotbar .slot[data-tool="seeds"]');
  if (seedSlot) {
    const n = G.seed ? (S.inventory[G.seed] || 0) : 0;
    seedSlot.dataset.count = n;
    seedSlot.classList.toggle('seed-count', n > 0);
  }
  $('#coins').textContent = S.me.coins;
  const st = S.me.stamina;
  const maxSt = S.me.maxStamina || 100;
  $('#stamina-fill').style.width = `${Math.round((st / maxSt) * 100)}%`;
  $('.stamina').classList.toggle('low', st < 30);
  $('.stamina').title = `기력 ${st}/${maxSt}`;
  $('#clock-day').textContent = `${CLK.day}일차`;
  const minute = clockMinute() % 1440;
  const hh = Math.floor(minute / 60), mm = Math.floor(minute % 60);
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  $('#clock-time').textContent = `${ampm} ${h12}:${String(mm).padStart(2, '0')}`;
  $('#clock-season').textContent = ['봄', '여름', '가을', '겨울'][Math.floor((CLK.day - 1) / 28) % 4];
  renderWeather();

  const friends = $('#friends');
  const peers = [...G.peers.values()];
  friends.innerHTML = peers.map((p) => `<div class="friend">${p.name}</div>`).join('');

  const chip = $('#zone-chip');
  const zone = zoneName();
  if (zone) { chip.hidden = false; chip.textContent = zone; } else chip.hidden = true;
  renderGoals();
  updateLabels();
}

// ── v20 2단계 · 첫날 목표 안내 ────────────────────────
// 처음 며칠(1~3일차) 동안 "오늘 할 일" 네 가지를 왼쪽 위에 보여 주고, 다 하면 스스로 사라집니다.
// 접기는 사용자 선택으로 남고(localStorage), 3일차가 지나면 더 띄우지 않습니다.
const GOALS_DONE_KEY = 'cozy-v20-goals-done';
const GOALS_FOLD_KEY = 'cozy-goals-collapsed';
let goalsAllDoneAt = 0;
let goalsBound = false;

function goalList() {
  const plots = S.plots || [];
  const col = S.life?.collection || {};
  const crops = ['turnip', 'potato', 'strawberry', 'corn'];
  const harvested = crops.some((c) => (col[c]?.count || 0) > 0);
  const shipped = (S.shipments || []).length > 0 || (S.shipmentTotal || 0) > 0;
  return [
    { id: 'till', text: '괭이로 밭 3칸 일구기', done: plots.length >= 3 },
    { id: 'plant', text: '씨앗을 심고 물 주기', done: plots.some((p) => p.item && p.watered) },
    { id: 'ship', text: '거둔 것을 출하 상자에 넣기', done: shipped && harvested },
    { id: 'hall', text: '마을 회관에 재료 내기', done: (S.life?.hall?.ledger || []).length > 0 },
  ];
}

export function renderGoals() {
  const el = document.getElementById('goals');
  if (!el) return;
  if (!goalsBound) {
    goalsBound = true;
    const btn = document.getElementById('goals-toggle');
    if (btn) btn.addEventListener('click', () => {
      const folded = el.classList.toggle('collapsed');
      localStorage.setItem(GOALS_FOLD_KEY, folded ? '1' : '0');
      sfx('ui');
    });
  }
  if (!S || CLK.day > 3 || localStorage.getItem(GOALS_DONE_KEY) === '1') { el.hidden = true; return; }
  const goals = goalList();
  const all = goals.every((g) => g.done);
  el.hidden = false;
  el.classList.toggle('collapsed', localStorage.getItem(GOALS_FOLD_KEY) === '1');
  el.classList.toggle('done-all', all);
  document.getElementById('goals-title').textContent = all ? '오늘 할 일을 다 했어요!' : (CLK.day === 1 ? '첫날 목표' : '오늘 할 일');
  document.getElementById('goals-list').innerHTML = goals.map((g) =>
    `<li class="${g.done ? 'done' : ''}"><span class="tick">${g.done ? '✓' : '○'}</span><span>${g.text}</span></li>`).join('');
  if (all) {
    if (!goalsAllDoneAt) goalsAllDoneAt = performance.now();
    else if (performance.now() - goalsAllDoneAt > 5200) {
      localStorage.setItem(GOALS_DONE_KEY, '1');
      el.hidden = true;
    }
  } else goalsAllDoneAt = 0;
}

export function renderFarmChip() {
  const el = document.getElementById('farm-chip');
  if (!el || !S?.me?.farming) return;
  const f = S.me.farming;
  const lv = el.querySelector('.farm-lv');
  if (lv) lv.textContent = `🌱 Lv.${f.level}`;
  const fill = el.querySelector('#farm-xp-fill');
  if (fill) fill.style.width = `${f.pct}%`;
  el.dataset.level = String(f.level);
  el.classList.toggle('max', f.next == null);
  el.title = f.next == null
    ? `농사 Lv.${f.level} · 최고 레벨`
    : `농사 Lv.${f.level} · 다음 레벨까지 ${f.need} XP`;
}

export let levelUpTimer = null;
export function showLevelUp(title, sub, variant = 'skill') {
  const el = document.getElementById('levelup');
  if (!el) return;
  el.className = `levelup ${variant}`;
  const ic = { tool: '🔨', fish: '🐟', heart: '💗', hall: '🏛️' }[variant] || '🌱';
  el.innerHTML = `<span class="lv-icon">${ic}</span>` +
    `<b>${title}</b><em>${sub || ''}</em>`;
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('pop');
  if (variant !== 'fish') sfx(variant === 'tool' ? 'upgrade' : 'levelup');
  clearTimeout(levelUpTimer);
  levelUpTimer = setTimeout(() => { el.hidden = true; }, variant === 'fish' || variant === 'hall' ? 3600 : 2500);
}

export function zoneName() {
  if (!isMap()) return S?.me.slot === Number(G.scene.split(':')[1]) ? '우리 집' : '친구 집';
  const f = tileOfFeet();
  const P = CFG.places || {};
  if (G.scene === 'farm') return inFarmTile(f.gx, f.gy) ? '공용 농장' : (P.farm?.name || '우리 농장');
  // v23 — 새로 채운 생활 공간은 이름을 따로 보여 줍니다.
  if (f.gx >= 37 && f.gy <= 8) return '바람자리';
  if (f.gx >= 38 && f.gy >= 44) return '보리네 과수원';
  if (f.gx >= 33 && f.gx <= 43 && f.gy >= 26 && f.gy <= 31) return '맑은여울 낚시 데크';
  if (f.gx <= 27 && f.gy >= 46) return '남쪽 들판';
  if (f.gx >= 22) return `${P.river || ''} 강가`.trim();
  if (f.gy >= 16 && f.gy <= 27 && f.gx >= 7 && f.gx <= 21) return `${P.village?.short || '마을'} 광장`;
  return P.village?.name || '마을';
}

export let labelLayer = null;
export function updateLabels() {
  if (!labelLayer) {
    labelLayer = document.createElement('div');
    labelLayer.className = 'label-layer';
    $('#hud').appendChild(labelLayer);
  }
  const want = [];
  for (const peer of G.peers.values()) {
    if (sceneOfPeer(peer) !== G.scene) continue;
    want.push({ id: 'p' + peer.id, text: peer.name, x: peer.rx, y: peer.ry });
  }
  // 집 이름표
  if (G.scene === 'farm') {
    for (const pl of S?.players || []) {
      const h = CFG.houses.find((x) => x.slot === pl.slot);
      if (!h) continue;
      want.push({ id: 'h' + pl.slot, text: `${pl.name}의 집`, x: h.doorX * T + 8, y: (h.y + h.h) * T - 18, house: true });
    }
    if (binNear()) want.push({ id: 'bin', text: '출하 상자', x: CFG.bin.x * T + 8, y: CFG.bin.y * T - 2 });
    const j = jarAhead();
    if (j >= 0 && S?.life?.jars?.slots?.[j]) {
      const js = S.life.jars.slots[j];
      const at = CFG.jarSlots[j];
      const txt = !js.item ? '절임통 (비었어요)' : js.ready && js.mine ? '절임 완성!' : '절이는 중…';
      want.push({ id: 'jar', text: txt, x: at.x * T + 8, y: at.y * T + 12 });
    }
  }
  if (isMap()) {
    for (const o of mapOf().objects) {
      if (o.type === 'sign' && o.label && nearPoint(o.x * T + 8, o.y * T + 12, 56)) {
        want.push({ id: 's' + o.x + ',' + o.y, text: o.label, x: o.x * T + 8, y: o.y * T + 30 });
      }
    }
  }
  if (G.scene === 'village') {
    const hl = CFG.hall;
    if (nearPoint(hl.doorX * T + 8, (hl.y + hl.h) * T + 6, 70)) {
      const st = S?.life?.hall?.stage || 0;
      want.push({ id: 'hall', text: st >= 5 ? '마을 회관 ✨' : `마을 회관 ${st}/5`, x: hl.doorX * T + 8, y: (hl.y + hl.h) * T - 12, house: true });
    }
    if (nearPoint(CFG.shop.doorX * T + 8, (CFG.shop.y + CFG.shop.h) * T + 6, 70)) {
      want.push({ id: 'shop', text: '달이의 잡화점', x: CFG.shop.doorX * T + 8, y: (CFG.shop.y + CFG.shop.h) * T - 12, house: true });
    }
    if (boardNear() || nearPoint((CFG.board.x + 1) * T, (CFG.board.y + 1) * T, 60)) {
      const left = (S?.life?.requests || []).filter((r) => !r.done).length;
      want.push({ id: 'board', text: left ? `의뢰 게시판 · ${left}개` : '의뢰 게시판 · 다 했어요', x: (CFG.board.x + 1) * T, y: CFG.board.y * T + 40 });
    }
  }
  const tNow = performance.now();
  want.push(...storyLabels());
  for (const n of G.npcs) {
    if (G.scene !== 'village' || !villagerVisible(n.id)) continue;
    if (n.bubble && tNow < n.bubbleAt) {
      want.push({ id: 'd' + n.id, text: n.bubble, x: n.x, y: n.y, bubble: true, dur: (n.bubbleAt - tNow) });
    } else if (Math.hypot(n.x - G.player.x, n.y - G.player.y) < 74) {
      want.push({ id: 'n' + n.id, text: n.name, x: n.x, y: n.y });
    }
  }
  const seen = new Set(want.map((w) => w.id));
  for (const el of [...labelLayer.children]) {
    if (!seen.has(el.dataset.id)) el.remove();
  }
  for (const w of want) {
    let el = labelLayer.querySelector(`[data-id="${w.id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'world-label';
      el.dataset.id = w.id;
      labelLayer.appendChild(el);
    }
    el.classList.toggle('bubble', !!w.bubble);
    el.textContent = w.text;
    // v18 — 캔버스와 같은 디바이스 픽셀 반올림(toScreen)으로 맞춥니다.
    const sp = toScreen(w.x, w.y - (w.bubble ? 72 : 56));
    el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%)`;
  }
}

// ── 획득 팝업 ───────────────────────────────────────────
// 얻은 자리 위로 "아이콘 +1 나뭇가지" 가 떠올랐다 사라집니다. 이름표와 같은 화면 좌표 계산을 씁니다.
const POPUP_LIFE = 1.1;
// 캐릭터 시트 셀은 80px 이지만 그려진 머리 꼭대기는 발에서 약 46px 위입니다.
const HEAD_H = 46;
const popups = [];
let popupLayer = null;
// v19 — 아이템 아이콘 캔버스는 종류마다 한 번만 그려 두고 복사합니다(획득 1회당 getContext·drawImage 비용 줄이기).
const iconCache = new Map();
function popupIcon(item) {
  const ic = item && ICONS[(CFG.items[item] || {}).icon || item];
  if (!ic) return null;
  let src = iconCache.get(item);
  if (!src) {
    src = document.createElement('canvas');
    src.width = 16; src.height = 16;
    const g = src.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(ic, 0, 0, 16, 16);
    iconCache.set(item, src);
  }
  const c = document.createElement('canvas');
  c.width = 16; c.height = 16;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
function fillPopup(el, item, qty, note) {
  el.textContent = '';
  const c = popupIcon(item);
  if (c) el.appendChild(c);
  const name = item ? ((CFG.items[item] || {}).name || item) : '';
  el.appendChild(document.createTextNode(item ? `+${qty} ${name}${note ? ' ' + note : ''}` : note));
}
/** 획득 팝업. item 이 null 이면 note 글자만(예: 낚시 "낚았다!") — 돌려받은 핸들로 retagPopup 해 내용을 바꿀 수 있습니다. */
export function pickupPopup(item, qty, _at, note = '') {
  if (!popupLayer) {
    popupLayer = document.createElement('div');
    popupLayer.className = 'label-layer pickup-layer';
    $('#hud').appendChild(popupLayer);
  }
  const el = document.createElement('div');
  el.className = 'pickup';
  fillPopup(el, item, qty, note);
  // 얻은 사람 머리 위에서 떠오릅니다(타일 위에 띄우면 캐릭터 머리와 겹쳐 잘 안 보여요).
  const x = Math.round(G.player.x), y = Math.round(G.player.y - HEAD_H);
  const t0 = performance.now();
  const stack = popups.filter((p) => t0 - p.t0 < 700).length;
  const p = { el, x, y, t0, stack };
  popups.push(p);
  // 붙이기 전에 위치·투명도를 먼저 정해 두어, 붙이는 순간 한 번만 레이아웃되게 합니다.
  updatePopups();
  popupLayer.appendChild(el);
  return p;
}
/** v19 — 이미 떠 있는 팝업의 내용을 바꿉니다(새 팝업을 하나 더 띄우지 않음). 사라졌으면 새로 띄웁니다. */
export function retagPopup(p, item, qty, note = '') {
  if (!p || !p.el.isConnected) return pickupPopup(item, qty, null, note);
  fillPopup(p.el, item, qty, note);
  p.t0 = Math.max(p.t0, performance.now() - 0.3 * 1000);   // 바뀐 내용을 읽을 시간만큼 조금 더 머뭅니다
  return p;
}
export function updatePopups() {
  const tNow = performance.now();
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    const age = (tNow - p.t0) / 1000;
    if (age > POPUP_LIFE) { p.el.remove(); popups.splice(i, 1); continue; }
    // 처음 0.15초에 톡 튀어 오르고, 그 뒤엔 천천히 떠오릅니다.
    const pop = Math.min(1, age / 0.15);
    const rise = 2 + 6 * pop + age * 8 + p.stack * 9;
    const sp = toScreen(p.x, p.y - rise);
    const scale = 0.7 + 0.3 * pop;
    p.el.style.transform = `translate(${sp.x}px, ${sp.y}px) translate(-50%, -100%) scale(${scale.toFixed(2)})`;
    p.el.style.opacity = String(age < 0.75 ? 1 : Math.max(0, 1 - (age - 0.75) / (POPUP_LIFE - 0.75)));
  }
}

export function tickHud() {
  if (!S) return;
  $('#coins').textContent = S.me.coins;
  const zone = zoneName();
  const chip = $('#zone-chip');
  if (chip.textContent !== zone) chip.textContent = zone;
  chip.hidden = !zone;
  const minute = clockMinute() % 1440;
  const hh = Math.floor(minute / 60), mm = Math.floor(minute % 60);
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  $('#clock-time').textContent = `${ampm} ${h12}:${String(mm).padStart(2, '0')}`;
  updateLabels();
  updatePopups();
  // v21 — 시간대에 맞춰 BGM 분위기를 바꿉니다(같은 값이면 아무 일도 없음).
  setBgmMood(moodFor(clockMinute()));
  if (!tickHud.goalsAt || performance.now() - tickHud.goalsAt > 900) {
    tickHud.goalsAt = performance.now();
    renderGoals();
  }
}

export let toastTimer = null;
// ── v20 · 도구 전환 칩 ──────────────────────────────────
// 휠로 도구를 바꾸거나 줌을 바꾸면 화면 아래 가운데에 이름을 잠깐 띄웁니다(PC).
// 모바일 가로에서는 같은 칩이 상시 떠 있어서, 잠시 뜬 글자가 끝나면 도구 이름으로 돌아갑니다.
let chipTimer = 0;
function chipText() {
  const nm = (TOOL_META[G.tool] || {}).name || '';
  const lv = (G.tool === 'hoe' || G.tool === 'water') ? toolLevel(G.tool) : 0;
  const g = (CFG.toolGrades || [])[lv];
  return `<b>${nm}</b>${lv > 0 ? ` · ${g.name}` : ''}`;
}
export function flashToolChip(text = null, ms = 1200) {
  const el = $('#tool-chip');
  if (!el) return;
  el.innerHTML = text || chipText();
  el.classList.add('show');
  clearTimeout(chipTimer);
  chipTimer = setTimeout(() => { el.classList.remove('show'); el.innerHTML = chipText(); }, ms);
}

// ── v21 날씨 표시 ─────────────────────────────────────────
// 서버가 계산한 오늘/내일 날씨를 그대로 보여 줍니다(클라이언트가 따로 추첨하지 않음).
function weatherLabel(w) {
  return w === 'rain' ? '비' : '맑음';
}
export function renderWeather() {
  const el = document.getElementById('clock-weather');
  if (!el) return;
  const w = S?.weather;
  if (!w) { el.hidden = true; return; }
  el.hidden = false;
  const rain = w.today === 'rain';
  el.textContent = rain ? '🌧' : '☀';
  el.title = `오늘 ${weatherLabel(w.today)} · 내일 ${weatherLabel(w.tomorrow)}`;
  el.classList.toggle('rain', rain);
}

export function toast(msg, ms = 2600) {
  window.__toastTimer = toastTimer;
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

export function pushChat(name, text, mine) {
  G.chat.push({ name, text, at: Date.now() });
  G.chat = G.chat.slice(-8);
  renderChatLog();
  const log = $('#chat-log');
  log.hidden = false;
  clearTimeout(pushChat.t);
  pushChat.t = setTimeout(() => { if ($('#chatbar').hidden) log.hidden = true; }, 8000);
}
export function renderChatLog() {
  $('#chat-log').innerHTML = G.chat.map((c) => `<div><b>${c.name}</b> ${escapeHtml(c.text)}</div>`).join('');
}
export function escapeHtml(s) { return s.replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m])); }

export function toggleChat() {
  const bar = $('#chatbar');
  bar.hidden = !bar.hidden;
  if (!bar.hidden) {
    renderChatLog();
    $('#chat-log').hidden = false;
    if (!IS_MOBILE) $('#chat-input').focus();
  } else {
    $('#chat-input').blur();
  }
}

export function submitChat() {
  const input = $('#chat-input');
  const text = input.value.trim();
  if (!text || !ws || ws.readyState !== 1) { input.value = ''; return; }
  ws.send(JSON.stringify({ t: 'chat', text }));
  input.value = '';
  sfx('ui');
}
