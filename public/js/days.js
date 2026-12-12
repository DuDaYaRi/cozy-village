// 포근한 마을 — 집 드나들기 · 잠자기 · 새 날 · 아침 정산 화면
import { $, CLK, G, T, clamp } from './core.js';
import { CFG, S, applyState } from './state.js';
import { api, refreshStateSoon, sendPos } from './net.js';
import { sfx } from './audio.js';
import { itemName, paintModalIcons } from './modals.js';
import { toast } from './hud.js';
import { isMap } from './map.js';

// ── 집 ──────────────────────────────────────────────────
export function enterHouse(slot) {
  sfx('door');
  G.scene = `house:${slot}`;
  G.player.x = 6.5 * T;
  G.player.y = 7.6 * T;
  G.player.dir = 'up';
  G.cam.init = false;
  G.walkPath = [];
  sendPos(true);
  toast(slot === S?.me.slot ? '우리 집이에요. 침대에서 잘 수 있어요' : '친구 집이에요');
}

export function leaveHouse(slot) {
  sfx('door');
  const h = CFG.houses[slot] || CFG.houses[0];
  G.scene = 'farm';
  G.player.x = h.doorX * T + 8;
  G.player.y = (h.y + h.h) * T + 16;
  G.player.dir = 'down';
  G.cam.init = false;
  G.walkPath = [];
  sendPos(true);
}

export async function trySleep() {
  if (isMap()) { toast('침대에서 잘 수 있어요'); return; }
  const slot = Number(G.scene.split(':')[1]) || 0;
  if (slot !== S?.me.slot) { toast('내 침대에서 자야 해요'); return; }
  G.sleeping = true;
  sfx('sleep');
  setDream('잠드는 중…');
  try {
    const res = await api('/api/sleep', { body: {} });
    if (res?.state) applyState(res.state);
    if (res?.mode === 'morning') {
      G.sleeping = false;
      hideDream();
      CLK.day = res.day;
      CLK.minuteAt = 360;
      CLK.at = Date.now();
      CLK.running = true;
      showMorning(res.day, res.from);
    } else if (res?.mode === 'dream') {
      setDream('친구도 잠들기를 기다리는 중…');
    } else if (!res?.ok) {
      G.sleeping = false;
      hideDream();
    }
  } catch {
    G.sleeping = false;
    hideDream();
    toast('잠들지 못했어요. 잠시 후 다시');
  }
}

export let dreamEl = null;
export function setDream(text) {
  G.dream = true;
  if (!dreamEl) {
    dreamEl = document.createElement('div');
    dreamEl.className = 'dream-overlay';
    dreamEl.innerHTML = '<div class="dream-box"><div class="zzz">Z z z</div><p></p><small>친구가 잠들면 함께 아침을 맞아요</small><button class="dream-cancel" type="button">일어나기</button></div>';
    dreamEl.querySelector('.dream-cancel').addEventListener('click', () => { G.sleeping = false; hideDream(); });
    document.getElementById('hud').appendChild(dreamEl);
  }
  dreamEl.querySelector('p').textContent = text;
  dreamEl.hidden = false;
}
export function setDreamText(t) {
  if (!dreamEl) setDream(t);
  else dreamEl.querySelector('p').textContent = t;
}
export function hideDream() {
  G.dream = false;
  if (dreamEl) dreamEl.hidden = true;
}

export function onNewDay(day, reason) {
  CLK.day = day;
  CLK.minuteAt = 360;
  CLK.at = Date.now();
  CLK.running = true;
  refreshStateSoon();
  hideDream();
  G.sleeping = false;
  if (reason === 'sleep' || reason === 'clock') {
    setTimeout(async () => {
      try {
        const st = await api('/api/state');
        if (st.ok) applyState(st);
        showMorning(day);
      } catch { /* noop */ }
    }, 200);
  }
}

export let shownMorning = 0;

/** v21 — 아침 안내에 오늘 날씨·자동 물주기·내일 예보를 한 줄. */
export function weatherLine() {
  const w = S?.weather;
  if (!w) return '';
  const today = w.today === 'rain' ? '오늘은 비가 와요. 밭에는 물이 자동으로 들었어요.' : '오늘은 맑아요.';
  const tomorrow = w.tomorrow === 'rain' ? ' 내일은 비 소식이 있어요.' : ' 내일도 맑을 거예요.';
  return `<div class="m-line weather">${w.today === 'rain' ? '🌧 ' : '☀ '}${today}${tomorrow}</div>`;
}

export function morningSummary(rep) {  if (!rep || !rep.items.length) return '어제는 상자에 넣어 둔 게 없었어요. 오늘 첫 수확을 노려 봐요.';
  const list = [...rep.items].sort((a, b) => b.qty - a.qty);
  const top = list[0];
  const others = list.length - 1;
  const nm = itemName(top.item);
  const rest = others > 0 ? ` 외 ${others}가지` : '';
  return `${nm} ${top.qty}개${rest}를 출하해 ${(rep.total || 0).toLocaleString()}동화를 받았어요.`;
}

export function showMorning(day, from) {
  if (shownMorning === day) return;
  shownMorning = day;
  const rep = S?.report;
  const items = rep?.items || [];
  const total = rep?.total || 0;
  const rows = items.map((it) => {
    const unit = it.qty ? Math.round(it.coins / it.qty) : 0;
    return `<div class="m-row">
        <canvas class="ic" width="32" height="32" data-icon="${it.item}"></canvas>
        <div class="m-nm">${itemName(it.item)}<small>${unit} G × ${it.qty}</small></div>
        <div class="m-sub">${it.coins.toLocaleString()} G</div>
      </div>`;
  }).join('');
  const farmLv = S?.me?.farming?.level ?? 0;
  $('#morning-title').textContent = `${day}일차 아침이 밝았어요`;
  $('#morning-body').innerHTML = `
    <div class="m-hero">
      <span class="m-sun"></span>
      <div class="m-hero-txt">
        <em>어제의 출하 정산</em>
        <div class="m-total"><b id="m-count">0</b><i>G</i></div>
      </div>
    </div>
    ${rows ? `<div class="m-list">${rows}</div>` : '<div class="m-empty">어제는 상자에 넣어 둔 게 없어요</div>'}
    <div class="m-line">${morningSummary(rep)}</div>
    ${weatherLine()}
    <div class="m-foot"><span>기력이 가득 찼어요</span><span class="m-chip">🌱 농사 Lv.${farmLv}</span></div>`;
  $('#morning').hidden = false;
  paintModalIcons();
  countUp($('#m-count'), total);
  if (total > 0) sfx('harvest');
}

export function countUp(el, total, ms = 780) {
  if (!el) return;
  const start = performance.now();
  let lastTick = 0;
  const step = (t) => {
    const k = clamp((t - start) / ms, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(total * e).toLocaleString();
    if (k < 1) {
      if (total > 0 && t - lastTick > 90) { lastTick = t; if (total > 60) sfx('coin'); }
      requestAnimationFrame(step);
    } else {
      el.textContent = total.toLocaleString();
    }
  };
  requestAnimationFrame(step);
}
