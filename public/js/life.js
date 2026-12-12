// 포근한 마을 v17 — 마을 생활(클라이언트)
// 농장↔마을 지도 넘어가기 · 낚시 미니게임 · 마을 회관 5단계와 축제 엔딩 · 의뢰 게시판 · 절임통 · 주민 선물·호감도 · 도감
// (PR #1 의 app.js 기능을 PR #2 의 ES 모듈 구조에 맞춰 옮겨 온 모듈입니다.)
import { garden } from './garden.js';
import { $, CLK, G, IS_MOBILE, T } from './core.js';
import { CFG, CHARS, ICONS, S, predict } from './state.js';
import { DPR, VH, VW, ctx } from './view.js';
import { clockMinute, sendPos, session } from './net.js';
import { sfx } from './audio.js';
import { mapOf, sceneGround, tileOfFeet } from './map.js';
import { keys } from './player.js';
import { impactFx } from './fx.js';
import { escapeHtml, pickupPopup, renderHUD, retagPopup, showLevelUp, toast } from './hud.js';
import { action, showDialogue, startSwing } from './interact.js';
import { onFishStory, showPlaceBanner, storyDone, storyTabHTML, villagerVisible } from './story.js';
import { closeModal, icon, itemName, openBag, openModal, openShop, paintModalIcons } from './modals.js';

// ── 작은 도우미 ─────────────────────────────────────────
export function npcName(id) { return (CFG.villagers[id] || {}).name || id; }
export function josa(word, a, b) {
  const ch = String(word).charCodeAt(String(word).length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return word + a;
  return word + ((ch - 0xac00) % 28 ? a : b);
}
export function invOf(id) { return id === 'coins' ? (S?.me?.coins || 0) : (S?.inventory?.[id] || 0); }
export function heartsText(h, max = 5) { return '♥'.repeat(h) + '♡'.repeat(Math.max(0, max - h)); }

// ── 지도 넘어가기 (페이드) ─────────────────────────────
let fadeEl = null;
export function goScene(scene, x, y, dir) {
  if (G.warping) return;
  G.warping = true;
  if (!fadeEl) {
    fadeEl = document.createElement('div');
    fadeEl.className = 'scene-fade';
    document.getElementById('app').appendChild(fadeEl);
  }
  fadeEl.classList.add('on');
  keys.clear();
  setTimeout(() => {
    G.scene = scene;
    G.player.x = x; G.player.y = y;
    if (dir) G.player.dir = dir;
    G.walkPath = [];
    G.cam.init = false;
    sendPos(true);
    renderHUD();
    fadeEl.classList.remove('on');
    G.warping = false;
    sfx('door');
    showPlaceBanner(scene);   // v19 — 전환이 끝난 뒤 1.8초 지역 이름
    if (scene === 'village' && !G.seenVillageHint) {
      G.seenVillageHint = true;
      toast('마을에 왔어요! 회관(북쪽)과 의뢰 게시판(광장 위)을 둘러봐요');
    }
  }, 220);
}

// ── 회관 완성 · 엔딩 — 마을 축제 ─────────────────────────
export function onHallFinished(fin) {
  G.hallShown = G.hallShown || {};
  if (G.hallShown[fin.stage]) return;
  G.hallShown[fin.stage] = true;
  showLevelUp(`회관 ${fin.stage}단계 완성!`, `${fin.unlockText} · ${fin.effect}`, 'hall');
  if (fin.ending) setTimeout(() => showEnding(), 2400);
}

let endingEl = null;
export function endingOpen() { return !!(endingEl && !endingEl.hidden); }
function endingKey() { return `cozy-v17-ending-${session?.v || ''}-${session?.p || ''}`; }
export function maybeShowEnding() {
  if (!S?.life?.hall?.done || G.endingAuto) return;
  try { if (localStorage.getItem(endingKey())) return; } catch { /* noop */ }
  G.endingAuto = true;
  setTimeout(() => showEnding(), 600);
}

export function showEnding(replay = false) {
  if (!CFG.ending) return;
  if (!endingEl) {
    endingEl = document.createElement('div');
    endingEl.className = 'ending';
    endingEl.innerHTML = `<div class="sparks"></div><div class="ending-card">
      <h2></h2><div class="ending-line"><canvas width="64" height="80"></canvas><div><b></b><p></p></div></div>
      <div class="ending-foot"><span class="ending-step"></span><button type="button" class="primary">다음</button></div></div>`;
    document.getElementById('hud').appendChild(endingEl);
    const sparks = endingEl.querySelector('.sparks');
    for (let i = 0; i < 36; i++) {
      const sp = document.createElement('i');
      sp.style.left = `${Math.random() * 100}%`;
      sp.style.top = `${Math.random() * 70}%`;
      sp.style.animationDelay = `${(Math.random() * 3).toFixed(2)}s`;
      sp.style.background = BUNTING[i % BUNTING.length];
      sparks.appendChild(sp);
    }
    endingEl.querySelector('button').addEventListener('click', () => stepEnding(1));
  }
  G.endingStep = 0;
  endingEl.hidden = false;
  endingEl.querySelector('h2').textContent = CFG.ending.title;
  stepEnding(0);
  sfx('levelup');
  if (!replay) { try { localStorage.setItem(endingKey(), '1'); } catch { /* noop */ } }
}

function stepEnding(d) {
  const lines = CFG.ending.lines;
  G.endingStep += d;
  if (G.endingStep >= lines.length) {
    if (G.endingStep === lines.length) {
      const wrap = endingEl.querySelector('.ending-line');
      wrap.querySelector('canvas').hidden = true;
      wrap.querySelector('b').textContent = '축하해요!';
      wrap.querySelector('p').textContent = '둘이 함께 마을을 되살렸어요. 농장은 계속 이어져요 — 도감을 채우고, 주민들과 더 친해지고, 매일 새 의뢰를 들어 주세요.';
      endingEl.querySelector('.ending-step').textContent = '';
      endingEl.querySelector('button').textContent = '마을로 돌아가기';
      return;
    }
    endingEl.hidden = true;
    endingEl.querySelector('button').textContent = '다음';
    return;
  }
  const ln = lines[G.endingStep];
  const wrap = endingEl.querySelector('.ending-line');
  const cv = wrap.querySelector('canvas');
  cv.hidden = ln.who === 'narrator';
  if (ln.who !== 'narrator' && CHARS[ln.who]) {
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 64, 80);
    g.drawImage(CHARS[ln.who].down[0], 0, 0);
  }
  wrap.querySelector('b').textContent = ln.who === 'narrator' ? '' : npcName(ln.who);
  wrap.querySelector('p').textContent = ln.text;
  endingEl.querySelector('.ending-step').textContent = `${G.endingStep + 1} / ${lines.length}`;
  if (d) sfx('ui');
}

// ── 축제 장식 (회관 5단계 이후 마을 광장) ─────────────────
const BUNTING = ['#d9534a', '#e8c24a', '#6aa84f', '#5f86b8', '#e58f9a', '#f2e7d6'];
export function drawFestival(t) {
  if (G.scene !== 'village' || !S?.life?.hall?.done) return;
  const strings = [[8, 16.6, 21, 16.6], [8, 27.2, 21, 27.2], [8, 16.6, 8, 27.2], [21, 16.6, 21, 27.2]];
  for (const [ax, ay, bx, by] of strings) {
    const x0 = ax * T, y0 = ay * T, x1 = bx * T, y1 = by * T;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.floor(len / 9);
    ctx.fillStyle = 'rgba(80,58,38,0.8)';
    for (let i = 0; i <= n * 3; i++) {
      const k = i / (n * 3);
      const sag = Math.sin(Math.PI * ((k * len / 64) % 1)) * 4;
      ctx.fillRect(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k + sag), 1, 1);
    }
    for (let i = 1; i < n; i++) {
      const k = i / n;
      const sag = Math.sin(Math.PI * ((k * len / 64) % 1)) * 4;
      const fx = Math.round(x0 + (x1 - x0) * k), fy = Math.round(y0 + (y1 - y0) * k + sag);
      ctx.fillStyle = BUNTING[i % BUNTING.length];
      const sway = Math.round(Math.sin(t / 400 + i) * 0.6);
      ctx.fillRect(fx - 2 + sway, fy + 1, 5, 2);
      ctx.fillRect(fx - 1 + sway, fy + 3, 3, 2);
      ctx.fillRect(fx + sway, fy + 5, 1, 1);
    }
  }
  // 밤에는 등불이 은은하게
  const m = clockMinute() % 1440;
  if (m >= 1080 || m < 360) {
    for (const o of mapOf().objects) {
      if (o.type !== 'lamp') continue;
      const a = 0.16 + ((Math.sin(t / 500 + o.x) + 1) / 2) * 0.1;
      ctx.fillStyle = `rgba(255,214,120,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(o.x * T + 8, o.y * T + 6, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ── 낚시 ─────────────────────────────────────────────────
// 버튼 하나(A / Space / 화면 꾹)로 끝까지: 던지기 → 입질 "!" 에 누르기 → 누르고 있으면 막대가 올라가는 릴 게이지.
// 어떤 물고기인지는 서버가 정하고, 다 끌어올린 뒤에야 알려 줍니다.
export const FISHING = { phase: null };
const REEL_H = 200;

function practiceLeft() {
  let n = 0;
  try { n = Number(localStorage.getItem('cozy-v17-fish-practice') || '0'); } catch { /* noop */ }
  return Math.max(0, 3 - n);
}

export async function startFishing(w) {
  if (FISHING.phase) return;
  const g = sceneGround();
  const dx = Math.sign(w.near.gx - tileOfFeet().gx), dy = Math.sign(w.near.gy - tileOfFeet().gy);
  const nx = w.near.gx + dx, ny = w.near.gy + dy;
  const spot = g[ny] && g[ny][nx] === '~' ? { gx: nx, gy: ny } : w.near;
  FISHING.phase = 'cast';
  FISHING.spot = spot;
  FISHING.castAt = performance.now();
  startSwing('rod');
  const res = await action('fishCast', {});
  if (!res?.cast) { FISHING.phase = null; return; }
  FISHING.cast = res.cast;
  FISHING.phase = 'wait';
  // v21 — 비 오는 날은 입질이 1.5배 빨리 옵니다.
  const wait = 1500 + Math.random() * 2600;
  FISHING.biteAt = performance.now() + wait / (res.cast.rain ? 1.5 : 1);
  setTimeout(() => sfx('splash'), 120);
}

export function fishingPress() {
  const f = FISHING;
  if (f.phase === 'wait') {
    // 입질 전에 당기면 찌만 올라옵니다(벌칙 없음)
    endFishing(false, '아직 입질이 없었어요. 다시 던져 봐요');
  } else if (f.phase === 'bite') {
    beginReel();
  } else if (f.phase === 'reel') {
    G.fishHold = true;
  }
}

export function beginReel() {
  const c = FISHING.cast;
  const practice = practiceLeft() > 0;
  FISHING.phase = 'reel';
  FISHING.practice = practice;
  FISHING.barH = Math.round(c.bar * (practice ? 1.3 : 1));
  FISHING.barY = 0;           // 막대 아랫변 (0 = 바닥)
  FISHING.barV = 0;
  FISHING.fishY = REEL_H * 0.35;
  FISHING.fishTarget = REEL_H * 0.5;
  FISHING.nextPick = performance.now() + c.every;
  FISHING.progress = 0.22;
  FISHING.reelStart = performance.now();
  G.fishHold = true;
  sfx('pick');
}

export function updateFishing(dt) {
  const f = FISHING;
  if (!f.phase) return;
  const t = performance.now();
  if (f.phase === 'wait' && t >= f.biteAt) {
    f.phase = 'bite';
    f.biteUntil = t + 900;
    sfx('coin');
  } else if (f.phase === 'bite' && t > f.biteUntil) {
    endFishing(false, '물고기가 달아났어요. 찌가 흔들리면 바로 눌러요!');
  } else if (f.phase === 'reel') {
    const c = f.cast;
    // 막대: 누르면 위로 가속, 떼면 아래로
    const acc = G.fishHold ? 520 : -430;
    f.barV += acc * dt;
    f.barV *= Math.max(0, 1 - 2.4 * dt);
    f.barY += f.barV * dt;
    if (f.barY < 0) { f.barY = 0; f.barV = Math.max(0, f.barV) * -0.2; }
    if (f.barY > REEL_H - f.barH) { f.barY = REEL_H - f.barH; f.barV = Math.min(0, f.barV) * -0.2; }
    // 물고기: 정해진 간격마다 새 목표로 헤엄
    if (t >= f.nextPick) {
      f.fishTarget = 10 + Math.random() * (REEL_H - 20);
      f.nextPick = t + c.every * (0.7 + Math.random() * 0.6);
    }
    f.fishY += (f.fishTarget - f.fishY) * Math.min(1, dt * (900 / c.every) * 2.2);
    const inside = f.fishY >= f.barY && f.fishY <= f.barY + f.barH;
    f.inside = inside;
    // 시작 1.2초는 줄어들지 않아요 — 막대를 물고기 쪽으로 옮길 시간
    const grace = t - f.reelStart < 1200;
    const loss = grace ? 0 : c.loss * (f.practice ? 0.5 : 1);
    f.progress += (inside ? c.gain : -loss) * dt;
    if (f.progress >= 1) endFishing(true);
    else if (f.progress <= 0 || t - f.reelStart > 25000) endFishing(false, '아깝다! 놓쳤어요. 다시 던져 봐요');
  }
}

async function endFishing(success, msg) {
  const f = FISHING;
  const wasReel = f.phase === 'reel';
  f.phase = null;
  G.fishHold = false;
  G.useHeld = false;
  if (wasReel && f.practice) {
    try {
      localStorage.setItem('cozy-v17-fish-practice', String(Number(localStorage.getItem('cozy-v17-fish-practice') || '0') + 1));
    } catch { /* noop */ }
  }
  if (!success) {
    if (msg) toast(msg);
    sfx('error');
    action('fishReel', { success: false });
    return;
  }
  // v19 — 어떤 물고기인지는 서버만 압니다(판정 규칙 그대로). 그래서 '낚았다'는 손맛(소리·물보라·팝업)은
  // 입력 즉시 주고, 응답이 오면 같은 팝업을 물고기 이름으로 바꿉니다(팝업 하나, 중복 없음).
  sfx('harvest');
  impactFx([f.spot], 'water');
  const pop = pickupPopup(null, 0, null, '🎣 낚았다!');
  G.lastPickupMs = 0;
  const res = await action('fishReel', { success: true });
  if (!res?.fish?.caught) { if (pop?.el) pop.el.remove(); return; }
  {
    const fi = res.fish;
    retagPopup(pop, fi.id, 1, fi.isNew ? 'NEW!' : '');
    showLevelUp(`${fi.name}${fi.isNew ? ' · NEW!' : ''}`, `${(CFG.fishTiers[fi.tier] || {}).label || ''} · ${fi.price} G — ${fi.desc}`, 'fish');
    onFishStory(res.story);   // v19 — E2 '이벤트 중 물고기 1마리'
    if (fi.treasure) setTimeout(() => { toast(`물속 보물상자에서 ${fi.treasure}동화를 찾았어요!`); sfx('coin'); }, 1200);
  }
}

export function drawBobber(t) {
  const f = FISHING;
  if (!f.phase || !f.spot || G.scene !== 'village') return;
  const bx = f.spot.gx * T + 8, by = f.spot.gy * T + 9;
  const bob = f.phase === 'bite' ? Math.round(Math.sin(t / 50) * 2) + 1 : f.phase === 'reel' ? 2 : Math.round(Math.sin(t / 380));
  // 낚싯줄
  const p = G.player;
  const hx = p.x + (p.dir === 'left' ? -12 : p.dir === 'right' ? 12 : 4), hy = p.y - 40;
  ctx.fillStyle = 'rgba(245,238,220,0.7)';
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    const sag = Math.sin(Math.PI * k) * 8;
    ctx.fillRect(Math.round(hx + (bx - hx) * k), Math.round(hy + (by - hy) * k + sag), 1, 1);
  }
  // 물결 고리
  ctx.fillStyle = 'rgba(220,240,250,0.55)';
  const r = 3 + ((t / 160) % 4);
  ctx.fillRect(Math.round(bx - r), by + 3, Math.round(r * 2), 1);
  // 찌 (빨강/흰색)
  ctx.fillStyle = '#d9534a';
  ctx.fillRect(bx - 1, by - 2 + bob, 3, 2);
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(bx - 1, by + bob, 3, 2);
  if (f.phase === 'bite') {
    ctx.fillStyle = '#ffe478';
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 92, 3, 8);
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 82, 3, 3);
  }
}

/** 화면 오른쪽 릴 게이지 (화면 좌표) */
export function drawFishingUI() {
  const f = FISHING;
  if (f.phase !== 'reel' && f.phase !== 'bite' && f.phase !== 'wait') return;
  const k = DPR;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  if (f.phase === 'reel') {
    // 상단 바(~56px)와 아래 핫바(~96px) 사이에 맞춰 그립니다 — 아이폰 가로에서도 가리지 않게
    const top = 58, bottom = VH - (IS_MOBILE ? 104 : 96);
    const labelH = f.practice ? 34 : 20;
    const H = Math.max(110, Math.min(REEL_H, bottom - top - labelH - 20));
    const sc = H / REEL_H;
    const W = 40;
    const x = Math.round(VW - W - (IS_MOBILE ? 160 : 90));
    const y = Math.round(top + labelH + 10 + (bottom - top - labelH - 20 - H) / 2);
    ctx.fillStyle = 'rgba(40,28,18,0.84)';
    ctx.fillRect(x - 10, y - labelH - 8, W + 34, H + labelH + 16);
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillStyle = '#fff6dc';
    ctx.textAlign = 'center';
    ctx.fillText(IS_MOBILE ? 'A 꾹 = 위로' : 'Space 꾹 = 위로', x + W / 2 + 7, y - labelH + 6);
    if (f.practice) {
      ctx.fillStyle = '#ffe478';
      ctx.fillText(`연습 · 남은 ${practiceLeft()}번`, x + W / 2 + 7, y - labelH + 20);
    }
    ctx.fillStyle = '#7fb6cf';
    ctx.fillRect(x, y, W, H);
    ctx.fillStyle = '#5f9ab5';
    for (let i = 0; i < H; i += 12) ctx.fillRect(x, y + i, W, 2);
    // 내 막대
    const bh = f.barH * sc, by = y + H - f.barY * sc - bh;
    ctx.fillStyle = f.inside ? 'rgba(150,220,110,0.95)' : 'rgba(150,220,110,0.6)';
    ctx.fillRect(x + 3, by, W - 6, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(x + 3, by, W - 6, 2);
    // 물고기 마커 (어떤 물고기인지는 잡은 뒤에 공개)
    const fy = y + H - f.fishY * sc;
    const ic = ICONS.fish1;
    if (ic) ctx.drawImage(ic, x + W / 2 - 11, fy - 11, 22, 22);
    // 진행도
    ctx.fillStyle = '#3b2a1c';
    ctx.fillRect(x + W + 6, y, 10, H);
    const ph = Math.round(H * Math.max(0, Math.min(1, f.progress)));
    ctx.fillStyle = f.progress > 0.66 ? '#8fd16a' : f.progress > 0.33 ? '#e8c24a' : '#d9534a';
    ctx.fillRect(x + W + 7, y + H - ph, 8, ph);
  } else {
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const msg = f.phase === 'bite' ? '지금이에요! 눌러요!' : '찌를 지켜봐요…';
    const w = ctx.measureText(msg).width + 28;
    ctx.fillStyle = f.phase === 'bite' ? 'rgba(120,70,20,0.9)' : 'rgba(40,28,18,0.7)';
    ctx.fillRect(VW / 2 - w / 2, 64, w, 30);
    ctx.fillStyle = f.phase === 'bite' ? '#ffe478' : '#fff6dc';
    ctx.fillText(msg, VW / 2, 84);
  }
  ctx.restore();
}

// ── 호감도 ───────────────────────────────────────────────
export function onHeart(h) {
  if (!h) return;
  if (h.heartUp) {
    const nm = CFG.villagers[h.villager]?.name || '';
    showLevelUp(`${nm}와(과) 하트 ${h.hearts}개!`, heartsText(h.hearts), 'heart');
  }
  for (const rw of h.rewards || []) setTimeout(() => toast(rw.text, 4200), h.heartUp ? 2600 : 0);
  if ($('#dialogue').dataset.npc === h.villager) $('#dlg-hearts').textContent = heartsText(h.hearts);
}

// ── 의뢰 게시판 · 회관 · 절임통 · 선물 · 도감 ────────────
export function openBoard() {
  sfx('ui');
  const reqs = S.life?.requests || [];
  const rows = reqs.map((r) => {
    const life = CFG.villagerLife[r.npc];
    const line = (life?.requestLines[r.line] || '{item} {qty}개가 필요해요.')
      .replace('{item}', itemName(r.item)).replace('{qty}', r.qty);
    const have = invOf(r.item);
    const who = r.doneBy ? ((S.players || []).find((p) => p.id === r.doneBy)?.name || '친구') : '';
    const right = r.done
      ? `<div class="price done">완료 · ${escapeHtml(who)}</div>`
      : `<div class="price">${r.reward} G</div><button data-deliver="${r.slot}" ${have >= r.qty ? '' : 'disabled'}>납품</button>`;
    return `<div class="row req-row ${r.done ? 'done' : ''}">${icon(r.item)}
      <div class="nm"><b>${npcName(r.npc)}</b> ${escapeHtml(line)}<small>가방 ${have}/${r.qty}개 · 호감 +${CFG.friendship.request}</small></div>${right}</div>`;
  }).join('');
  openModal(`<h2>의뢰 게시판</h2>
    <div class="shop-tabs"><button class="on" data-garden>💧 오늘의 물길 정원 · 꽃 수첩</button></div>
    <p>오늘의 부탁이에요. 납품하면 바로 동화를 받고 주민과 더 친해져요. 의뢰는 매일 아침 새로 붙어요.</p>
    ${rows || '<div class="empty">오늘은 의뢰가 없어요.</div>'}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

export function openHall() {
  sfx('door');
  const h = S.life?.hall || { stage: 0, need: [], ledger: [] };
  const pips = CFG.hallStages.map((st) => `<span class="pip ${st.stage <= h.stage ? 'on' : ''}" title="${st.name}">${st.stage}</span>`).join('');
  const doneList = CFG.hallStages.filter((st) => st.stage <= h.stage)
    .map((st) => `<li>✔ ${st.name} — <b>${st.effect}</b></li>`).join('');
  let body;
  if (h.done) {
    body = `<div class="hall-done"><b>마을 회관이 완전히 되살아났어요!</b><p>${CFG.ending.title}</p>
      <button data-replay-ending>축제 다시 보기</button></div>`;
  } else {
    const def = CFG.hallStages[h.stage];
    const rows = (h.need || []).map((n) => {
      const mine = invOf(n.item);
      const left = n.qty - n.have;
      const nm = n.item === 'coins' ? '동화' : itemName(n.item);
      const ic = n.item === 'coins' ? '<span class="coin-ic"></span>' : icon(n.item);
      const pct = Math.round((n.have / n.qty) * 100);
      const btn = left <= 0 ? '<div class="price done">다 모였어요</div>'
        : `<button data-donate="${n.item}" ${mine > 0 ? '' : 'disabled'}>${n.item === 'coins' ? Math.min(left, mine).toLocaleString() + ' G 내기' : '기부'}</button>`;
      return `<div class="row hall-row">${ic}<div class="nm">${nm} <b>${n.have.toLocaleString()}/${n.qty.toLocaleString()}</b>
        <i class="hall-bar"><b style="width:${pct}%"></b></i><small>내 가방 ${mine.toLocaleString()}</small></div>${btn}</div>`;
    }).join('');
    body = `<div class="hall-stage"><em>${def.stage}단계</em><b>${def.name}</b><p>${def.desc}</p><span class="effect">완성하면: ${def.effect}</span></div>${rows}`;
  }
  const names = Object.fromEntries((S.players || []).map((p) => [p.id, p.name]));
  const per = {};
  for (const l of h.ledger || []) {
    const k = names[l.player] || '친구';
    per[k] = (per[k] || 0) + (l.item === 'coins' ? 0 : l.qty);
  }
  const ledger = Object.entries(per).map(([n, q]) => `${escapeHtml(n)} 재료 ${q}개`).join(' · ');
  openModal(`<h2>마을 회관</h2>
    <div class="hall-pips">${pips}</div>
    ${body}
    ${doneList ? `<ul class="hall-list">${doneList}</ul>` : ''}
    <p class="ledger">${ledger ? '함께 낸 것 — ' + ledger : '둘이 함께 채우면 두 배 빨라요. 혼자서도 끝까지 갈 수 있어요.'}</p>
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

export function openJar(slot) {
  sfx('ui');
  const j = (S.life?.jars?.slots || [])[slot];
  if (!j) return;
  let body;
  if (j.item && j.ready && j.mine) {
    body = `<div class="row">${icon('pickle-' + j.item)}<div class="nm">${itemName('pickle-' + j.item)} 완성!<small>${CFG.items['pickle-' + j.item].price} G</small></div>
      <button data-jar-take="${slot}">꺼내기</button></div>`;
  } else if (j.item) {
    body = `<div class="row">${icon(j.item)}<div class="nm">${itemName(j.item)} 절이는 중…<small>${j.mine ? '하룻밤 자고 나면 익어요' : '친구가 담근 절임이에요'}</small></div></div>`;
  } else {
    const crops = Object.keys(CFG.crops).filter((c) => invOf(c) > 0);
    body = crops.map((c) => `<div class="row">${icon(c)}<div class="nm">${itemName(c)} ×${invOf(c)}<small>→ ${itemName('pickle-' + c)} ${CFG.items['pickle-' + c].price} G</small></div>
      <button data-jar-put="${slot}" data-item="${c}">넣기</button></div>`).join('')
      || '<div class="empty">넣을 작물이 없어요. 밭에서 거둔 작물을 넣으면 다음 날 아침 ×3 값 절임이 돼요.</div>';
  }
  openModal(`<h2>절임통 ${slot + 1}호</h2>${body}<button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

export function openGiftPicker(npc) {
  const items = Object.entries(S.inventory || {}).filter(([id, q]) => q > 0 && CFG.items[id] && !CFG.items[id].seed);
  const life = CFG.villagerLife[npc];
  const fr = S.life?.friends?.[npc] || { hearts: 0 };
  const rows = items.map(([id, q]) => {
    // 하트 2개부터는 취향 힌트가 보여요
    const hint = fr.hearts >= 2 && life ? (life.loved.includes(id) ? '<em class="taste love">아주 좋아해요</em>' : life.liked.includes(id) ? '<em class="taste like">좋아해요</em>' : '') : '';
    return `<div class="row">${icon(id)}<div class="nm">${itemName(id)} ×${q}${hint}</div><button data-gift="${npc}" data-item="${id}">주기</button></div>`;
  }).join('');
  openModal(`<h2>${npcName(npc)}에게 선물</h2><p>하루에 한 번 줄 수 있어요. ${fr.hearts >= 2 ? '' : '하트 2개가 되면 좋아하는 게 보여요.'}</p>
    ${rows || '<div class="empty">줄 수 있는 게 없어요.</div>'}<button class="close" data-close>취소</button>`);
  paintModalIcons();
}

export let bagTab = 'items';
export function openRanch() { bagTab='ranch'; openBag(); }
export function collectionHTML() {
  const groups = [
    ['작물', Object.keys(CFG.crops)],
    ['물고기', Object.keys(CFG.fish)],
    ['절임', Object.keys(CFG.pickles)],
    ...(CFG.recipes ? [['요리', Object.keys(CFG.recipes)]] : []),
  ];
  const col = S.life?.collection || {};
  let got = 0, all = 0;
  const html = groups.map(([title, ids]) => {
    const cells = ids.map((id) => {
      all++;
      const c = col[id];
      if (c) got++;
      let desc = CFG.fish[id]?.desc || '';
      // v19 — 전설 〈다리 밑 황금빛〉: 잡았으면 옛말을 덧붙이고, 못 잡았어도 다리 난간 이야기(E2)가 끝났으면 힌트를 보여 줍니다.
      const lg = CFG.legend;
      if (lg && id === lg.fish && c) desc = `${desc} ${lg.saying}`.trim();
      const hint = lg && id === lg.fish && !c && storyDone('E2') ? `옛말: ${lg.saying} (${lg.hint})` : '';
      return `<div class="dex ${c ? 'got' : ''}" title="${c ? itemName(id) : '???'}">${icon(id, c ? '' : 'unknown')}
        <b>${c ? itemName(id) : '???'}</b><small>${c ? `${c.count}개 · ${c.first}일차${desc ? ' · ' + desc : ''}` : (hint || '아직 못 만났어요')}</small></div>`;
    }).join('');
    return `<h3>${title}</h3><div class="dex-grid">${cells}</div>`;
  }).join('');
  return `<p class="dex-count">도감 <b>${got}/${all}</b></p>${html}`;
}

export function villageTabHTML() {
  const fr = S.life?.friends || {};
  const rows = Object.keys(CFG.villagerLife).filter(villagerVisible).map((id) => {
    const f = fr[id] || { hearts: 0, points: 0 };
    const v = CFG.villagers[id];
    return `<div class="row"><div class="nm"><b>${v.name}</b> <span class="hearts">${heartsText(f.hearts)}</span>
      <small>${v.role} · ${f.talked ? '오늘 이야기함' : '오늘 아직 못 만남'} · ${f.gifted ? '선물 완료' : '선물 가능'}</small></div></div>`;
  }).join('');
  const h = S.life?.hall || { stage: 0 };
  const fishing = S.life?.fishing || { caught: 0, cap: 4 };
  return `<h3>주민</h3>${rows}
    ${storyTabHTML(escapeHtml)}
    <h3>${escapeHtml(CFG.places?.village?.name || '마을')}</h3>
    <div class="row"><div class="nm">마을 회관 <b>${h.stage}/5단계</b><small>${h.done ? '완성! 축제가 열렸어요' : `다음: ${h.next?.name} — ${h.next?.effect}`}</small></div></div>
    <div class="row"><div class="nm">오늘 낚시 <b>${fishing.caught}/${fishing.cap}마리</b><small>${fishing.legend ? '전설의 물고기가 나타나요' : '회관 4단계나 모모 하트 4개면 전설의 물고기가 나와요'}</small></div></div>`;
}

/** 모달 안 v17 버튼 처리. 처리했으면 true (input.js 의 모달 클릭 핸들러가 부릅니다). */
export async function onLifeModalClick(e) {
  if (e.target.closest("[data-garden]")) {
    garden($("#modal-body"), CLK.day, JSON.stringify([session.v,session.p]), openBoard, sfx);
    return true;
  }
  const pen = e.target.closest('[data-ranch]');
  if (pen) {
    const root = $('#modal-body');
    root.querySelectorAll('[data-ranch]').forEach(b => { b.disabled = true; });
    const {ranch:op,kind} = pen.dataset;
    const result = await action('ranch', {op,kind});
    if (result?.ok) {
      sfx('harvest');
      const spec = CFG.stock[kind];
      const msg = {build:'축사를 지었어요',buy:'가족이 됐어요',feed:'먹이를 줬어요',
        collect:itemName(spec.product)+' 수확 완료'};
      toast(spec.name+' · '+msg[op]);
    }
    if (!$('#modal').hidden && root.contains(pen)) openBag();
    return true;
  }
  const dish = e.target.closest('[data-cook]');
  if (dish) {
    const root = $('#modal-body');
    const scroll = root.scrollTop;
    root.querySelectorAll('[data-cook]').forEach(b => { b.disabled = true; });
    const result = await action('cook', { item: dish.dataset.cook });
    if (result?.cooked) {
      sfx('harvest');
      toast(`${itemName(result.cooked)} 완성! 가방에 담았어요.`);
    }
    if (!$('#modal').hidden && root.contains(dish)) {
      openBag();
      root.scrollTop = scroll;
    }
    return true;
  }
  const bagT = e.target.closest('[data-bag-tab]');
  if (bagT) {
    bagTab = bagT.dataset.bagTab;
    openBag();
    return true;
  }
  const deliver = e.target.closest('[data-deliver]');
  if (deliver) {
    deliver.disabled = true;
    const slot = Number(deliver.dataset.deliver);
    const r = (S.life?.requests || []).find((x) => x.slot === slot);
    // v19 — 가방에 충분히 있으면 보상(동화)·소모를 입력 즉시 보여 줍니다. 서버가 거절하면 그 만큼만 되돌립니다.
    if (r && !r.done && invOf(r.item) >= r.qty) {
      predict((s) => {
        s.me.coins += r.reward;
        s.inventory[r.item] = Math.max(0, (s.inventory[r.item] || 0) - r.qty);
        const q = s.life.requests.find((x) => x.slot === slot);
        if (q) q.done = true;
      });
      sfx('coin');
      toast(`${npcName(r.npc)}의 부탁을 들어줬어요! +${r.reward} G`);
      openBoard();
      const res = await action('request', { slot }, {
        undo: (s) => {
          s.me.coins = Math.max(0, s.me.coins - r.reward);
          s.inventory[r.item] = (s.inventory[r.item] || 0) + r.qty;
          const q = s.life.requests.find((x) => x.slot === slot);
          if (q) q.done = false;
        },
      });
      if (res?.delivered) onHeart(res.heart);
      return true;
    }
    const res = await action('request', { slot });
    if (res?.delivered) {
      sfx('coin');
      toast(`${npcName(res.delivered.npc)}의 부탁을 들어줬어요! +${res.delivered.reward} G`);
      onHeart(res.heart);
    }
    openBoard();
    return true;
  }
  const don = e.target.closest('[data-donate]');
  if (don) {
    don.disabled = true;
    const res = await action('donate', { item: don.dataset.donate });
    if (res?.donated) {
      sfx('coin');
      if (res.finished) {
        closeModal();
        onHallFinished(res.finished);
        return true;
      }
      const what = res.donated.item === 'coins' ? res.donated.qty.toLocaleString() + '동화' : itemName(res.donated.item) + ' ' + res.donated.qty + '개';
      toast(`${josa(what, '을', '를')} 회관에 냈어요`);
    }
    openHall();
    return true;
  }
  if (e.target.closest('[data-replay-ending]')) { closeModal(); showEnding(true); return true; }
  const buyJar = e.target.closest('[data-buy-jar]');
  if (buyJar) {
    buyJar.disabled = true;
    const res = await action('buyJar', {});
    if (res?.jar) { sfx('upgrade'); toast(`절임통 ${res.jar.slot + 1}호를 들였어요. 농장 출하 상자 옆에 있어요`); }
    openShop('tools');
    return true;
  }
  const jp = e.target.closest('[data-jar-put]');
  if (jp) {
    const res = await action('jarPut', { slot: Number(jp.dataset.jarPut), item: jp.dataset.item });
    if (res?.jarPut) { sfx('splash'); toast(`${josa(itemName(res.jarPut.item), '을', '를')} 절이기 시작했어요. 내일 아침이면 익어요`); }
    closeModal();
    return true;
  }
  const jt = e.target.closest('[data-jar-take]');
  if (jt) {
    const slot = Number(jt.dataset.jarTake);
    const js = S.life?.jars?.slots?.[slot];
    // v19 — 다 익은 내 절임통이면 절임(pickle-작물)을 입력 즉시 가방에 넣고 팝업을 띄웁니다.
    if (js && js.item && js.ready && js.mine) {
      const pickle = 'pickle-' + js.item, prev = { ...js };
      predict((s) => {
        s.inventory[pickle] = (s.inventory[pickle] || 0) + 1;
        Object.assign(s.life.jars.slots[slot], { item: null, owner: null, ready: false, mine: false });
      });
      closeModal();
      sfx('harvest');
      pickupPopup(pickle, 1, null);
      toast(`${itemName(pickle)} 완성! 가방에 넣었어요`);
      action('jarTake', { slot }, {
        undo: (s) => {
          s.inventory[pickle] = Math.max(0, (s.inventory[pickle] || 0) - 1);
          if (!s.life.jars.slots[slot].item) Object.assign(s.life.jars.slots[slot], prev);
        },
      });
      return true;
    }
    const res = await action('jarTake', { slot });
    if (res?.jarTake) { sfx('harvest'); toast(`${res.jarTake.name} 완성! 가방에 넣었어요`); }
    closeModal();
    return true;
  }
  const gf = e.target.closest('[data-gift]');
  if (gf) {
    const npc = gf.dataset.gift;
    const res = await action('gift', { npc, item: gf.dataset.item });
    closeModal();
    if (res?.gift) {
      const v = CFG.villagers[npc];
      showDialogue(v.name, v.role, res.gift.reply, npc, { face: CFG.giftFaces?.[res.gift.taste] || 'base' });
      sfx(res.gift.taste === 'loved' || res.gift.taste === 'liked' ? 'harvest' : 'ui');
      onHeart(res.heart);
    }
    return true;
  }
  return false;
}
