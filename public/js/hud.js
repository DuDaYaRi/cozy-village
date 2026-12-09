// 포근한 마을 — HUD: 핫바 · 상단 정보 · 레벨업 배너 · 이름표 · 토스트 · 채팅
import { $, CLK, G, IS_MOBILE, T } from './core.js';
import { CFG, ICONS, S } from './state.js';
import { zoom } from './view.js';
import { clockMinute, ws } from './net.js';
import { sfx } from './audio.js';
import { tileOfFeet } from './map.js';
import { toolLevel } from './tools.js';
import { binNear, inFarmTile } from './interact.js';

// ── HUD ─────────────────────────────────────────────────
export const TOOL_META = {
  hoe: { name: '괭이', icon: 'hoe' },
  water: { name: '물', icon: 'water' },
  axe: { name: '도끼', icon: 'axe' },
  pickaxe: { name: '곡괭이', icon: 'pickaxe' },
  scythe: { name: '낫', icon: 'scythe' },
  seeds: { name: '씨앗', icon: 'seeds' },
  hand: { name: '손', icon: 'hand' },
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
    g.drawImage(ICONS[c.dataset.icon], 0, 0, 32, 32);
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
  $('#stamina-fill').style.width = `${st}%`;
  $('.stamina').classList.toggle('low', st < 30);
  $('#clock-day').textContent = `${CLK.day}일차`;
  const minute = clockMinute() % 1440;
  const hh = Math.floor(minute / 60), mm = Math.floor(minute % 60);
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  $('#clock-time').textContent = `${ampm} ${h12}:${String(mm).padStart(2, '0')}`;
  $('#clock-season').textContent = ['봄', '여름', '가을', '겨울'][Math.floor((CLK.day - 1) / 28) % 4];

  const friends = $('#friends');
  const peers = [...G.peers.values()];
  friends.innerHTML = peers.map((p) => `<div class="friend">${p.name}</div>`).join('');

  const chip = $('#zone-chip');
  const zone = zoneName();
  if (zone) { chip.hidden = false; chip.textContent = zone; } else chip.hidden = true;
  updateLabels();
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
  el.innerHTML = `<span class="lv-icon">${variant === 'tool' ? '🔨' : '🌱'}</span>` +
    `<b>${title}</b><em>${sub || ''}</em>`;
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('pop');
  sfx(variant === 'tool' ? 'upgrade' : 'levelup');
  clearTimeout(levelUpTimer);
  levelUpTimer = setTimeout(() => { el.hidden = true; }, 2500);
}

export function zoneName() {
  if (G.scene !== 'world') return S?.me.slot === Number(G.scene.split(':')[1]) ? '우리 집' : '친구 집';
  const f = tileOfFeet();
  if (inFarmTile(f.gx, f.gy)) return '공용 농장';
  if (f.gx >= 34) return f.gx >= 52 ? '강가' : '마을 광장';
  return '';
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
    if (peer.scene !== G.scene) continue;
    want.push({ id: 'p' + peer.id, text: peer.name, x: peer.rx, y: peer.ry });
  }
  // 집 이름표
  if (G.scene === 'world') {
    for (const pl of S?.players || []) {
      const h = CFG.houses.find((x) => x.slot === pl.slot);
      if (!h) continue;
      want.push({ id: 'h' + pl.slot, text: `${pl.name}의 집`, x: h.doorX * T + 8, y: (h.y + h.h) * T - 18, house: true });
    }
  }
  if (G.scene === 'world' && binNear()) {
    want.push({ id: 'bin', text: '출하 상자', x: CFG.bin.x * T + 8, y: CFG.bin.y * T - 2 });
  }
  const tNow = performance.now();
  for (const n of G.npcs) {
    if (G.scene !== 'world') continue;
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
    const sx = (w.x - G.cam.x) * zoom;
    const sy = (w.y - (w.bubble ? 72 : 56) - G.cam.y) * zoom;
    el.style.transform = `translate(${Math.round(sx)}px, ${Math.round(sy)}px) translate(-50%, -100%)`;
  }
}

export function tickHud() {
  if (!S) return;
  $('#coins').textContent = S.me.coins;
  const minute = clockMinute() % 1440;
  const hh = Math.floor(minute / 60), mm = Math.floor(minute % 60);
  const ampm = hh < 12 ? '오전' : '오후';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  $('#clock-time').textContent = `${ampm} ${h12}:${String(mm).padStart(2, '0')}`;
  updateLabels();
}

export let toastTimer = null;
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
