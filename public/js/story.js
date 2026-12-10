// 포근한 마을 v19 — 세계관 · 스토리 이벤트(E1~E4) · 초상화 대화 · 지역 배너 (제안서 v18 2·3·5·6절)
// 이벤트 진행은 서버(src/life.js storyState)가 정하고, 여기서는 보여 주기만 합니다.
//  · 장면은 그 장소에 가까이 가면 내 화면에서만 재생합니다(친구 화면은 멈추지 않습니다 — 강제 컷신 금지).
//  · 장면 중에는 이동·도구 입력을 잠그고, 클릭/Space/E 로 넘기고 Esc·건너뛰기로 끝냅니다.
import { $, G, T } from './core.js';
import { CFG, OBJS, PORTRAITS, S, STORY_OBJS } from './state.js';
import { ctx } from './view.js';
import { sfx } from './audio.js';
import { action, nearPoint, showDialogue } from './interact.js';
import { onHeart } from './life.js';
import { toast } from './hud.js';

// ── 초상화 ───────────────────────────────────────────────
/** 대화창 초상화를 바꿉니다. 그 주민 그림이 없으면 초상화 칸을 숨기고 지금 대화창 그대로 둡니다. */
export function setFace(face = 'base', who = $('#dialogue').dataset.who || '') {
  const cv = $('#dlg-portrait');
  const set = who ? PORTRAITS?.[who] : null;
  const img = set && (set[face] || set.base);
  const dlg = $('#dialogue');
  dlg.dataset.who = who;
  if (!img) {
    cv.hidden = true;
    dlg.classList.remove('has-portrait');
    return false;
  }
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  g.drawImage(img, 0, 0);
  cv.hidden = false;
  dlg.classList.add('has-portrait');
  dlg.dataset.face = face;
  return true;
}

// ── 장면 재생기 ───────────────────────────────────────────
const SCENE = { lines: null, i: 0, resolve: null };
export function sceneOpen() { return !!SCENE.lines; }

function speakerName(who) {
  if (who === 'narrator') return '';
  if (who === 'p0' || who === 'p1') {
    const slot = who === 'p0' ? 0 : 1;
    return (S?.players || []).find((p) => p.slot === slot)?.name || S?.life?.story?.names?.[slot] || '';
  }
  return CFG.villagers[who]?.name || who;
}

function showSceneLine() {
  const ln = SCENE.lines[SCENE.i];
  const dlg = $('#dialogue');
  clearTimeout(showDialogue.t);
  dlg.classList.add('scene');
  dlg.classList.toggle('narration', ln.who === 'narrator');
  $('#dlg-name').textContent = speakerName(ln.who);
  $('#dlg-role').textContent = ln.who === 'narrator' ? '' : (CFG.villagers[ln.who]?.role || '');
  $('#dlg-hearts').textContent = '';
  $('#dlg-text').textContent = ln.text;
  $('#dlg-gift').hidden = true;
  $('#dlg-story').hidden = true;
  $('#dlg-close').textContent = '건너뛰기';
  $('#dlg-next').hidden = false;
  dlg.dataset.npc = '';
  // 플레이어·해설 줄은 초상화를 넣지 않습니다(제안서 5.1). 주민 줄만 그 주민 표정으로.
  setFace(ln.face || 'base', CFG.villagers[ln.who] ? ln.who : '');
  dlg.hidden = false;
}

/**
 * 장면 재생 — lines: [{ who, face, text }] (이미 {p0}·{p1} 치환된 줄). 끝나면(또는 건너뛰면) resolve.
 * @returns {Promise<boolean>} 끝까지 봤으면 true, 건너뛰었으면 false
 */
export function playScene(lines) {
  if (SCENE.lines) endScene(false);
  if (!lines || !lines.length) return Promise.resolve(true);
  SCENE.lines = lines;
  SCENE.i = 0;
  G.walkPath = [];
  showSceneLine();
  sfx('ui');
  return new Promise((r) => { SCENE.resolve = r; });
}

export function sceneNext() {
  if (!SCENE.lines) return;
  SCENE.i++;
  if (SCENE.i >= SCENE.lines.length) { endScene(true); return; }
  showSceneLine();
  sfx('ui');
}

export function endScene(finished = false) {
  if (!SCENE.lines) return;
  const r = SCENE.resolve;
  SCENE.lines = null;
  SCENE.resolve = null;
  const dlg = $('#dialogue');
  dlg.hidden = true;
  dlg.classList.remove('scene', 'narration');
  $('#dlg-close').textContent = '닫기';
  $('#dlg-next').hidden = true;
  if (r) r(finished);
}

/** 장면 줄을 이 마을 사람 이름으로 바꿉니다(src/world.js sceneLines 와 같은 규칙). 혼자면 p1 줄은 건너뜁니다. */
export function sceneLines(lines, names) {
  const [p0, p1] = names;
  const out = [];
  for (const ln of lines || []) {
    if (!p1 && (ln.who === 'p1' || ln.text.includes('{p1}'))) continue;
    out.push({ ...ln, text: ln.text.replaceAll('{p0}', p0 || '').replaceAll('{p1}', p1 || '') });
  }
  return out;
}

function villageNames() {
  const by = (slot) => (S?.players || []).find((p) => p.slot === slot)?.name || S?.life?.story?.names?.[slot] || null;
  return [by(0), by(1)];
}

// ── 이벤트 상태 ──────────────────────────────────────────
export function storyDef(id) { return (CFG.story || []).find((e) => e.id === id); }
export function storyEvents() { return S?.life?.story?.events || []; }
export function storyDone(id) { return storyEvents().some((e) => e.id === id && e.done); }
export function storyStarted(id) { return storyEvents().some((e) => e.id === id && e.state >= 1); }

/** 그 주민이 마을에 나와 있는지(appear 이벤트가 켜졌는지) */
export function villagerVisible(id) {
  const need = CFG.villagers[id]?.appear;
  return !need || storyStarted(need);
}

/** 지금 할 수 있는 일들 — [{ ev, key, part }] */
export function openParts() {
  const out = [];
  for (const e of storyEvents()) {
    if (e.done || e.state !== 1 || !e.seenStart) continue;
    const ev = storyDef(e.id);
    if (!ev) continue;
    for (const [key, part] of Object.entries(ev.parts)) if (!e.parts[key]) out.push({ ev, key, part });
  }
  return out;
}

export function npcPart(npcId) { return openParts().find((x) => x.part.npc === npcId) || null; }

export function spotPart() {
  if (G.scene !== 'village') return null;
  return openParts().find((x) => x.part.at && nearPoint(x.part.at.x * T + 8, x.part.at.y * T + 8, 30)) || null;
}

export function needText(needs) {
  const nm = (k) => (k === 'anyFish' ? '물고기' : (CFG.items[k]?.name || k));
  return Object.entries(needs || {}).map(([k, q]) => `${nm(k)} ${q}`).join(' · ');
}

let playing = false;
const shownStart = new Set();
/** 상태가 바뀔 때마다 부릅니다 — 새로 받은 완료 보상 알림 + 아직 안 본 시작 장면이 있으면 그 장소에서 재생. */
export function onStoryState(prev) {
  const st = S?.life?.story;
  if (!st) return;
  for (const rw of st.rewardsNew || []) {
    setTimeout(() => { toast(`〈${rw.title}〉 이야기 끝! ${rw.text}`, 5200); sfx('levelup'); }, 300);
  }
  for (const e of st.events) {
    const was = prev?.life?.story?.events?.find((x) => x.id === e.id);
    if (!was && prev?.life?.story && !e.seenStart) {
      const ev = storyDef(e.id);
      if (ev) setTimeout(() => toast(`새 이야기 〈${ev.title}〉 — ${ev.place}에 가 봐요`, 4200), 600);
    }
  }
}

/** 메인 루프에서 매 프레임 — 아직 안 본 시작 장면의 장소 가까이 오면 재생합니다. */
export function tickStory() {
  if (playing || SCENE.lines || G.sleeping || G.warping || G.scene !== 'village') return;
  if (!$('#modal').hidden || !$('#morning').hidden) return;
  for (const e of storyEvents()) {
    if (e.seenStart || shownStart.has(e.id)) continue;
    const ev = storyDef(e.id);
    if (!ev?.scenes?.start || !ev.at) continue;
    if (!nearPoint(ev.at.x * T + 8, ev.at.y * T + 8, 3.5 * T)) continue;
    playing = true;
    shownStart.add(e.id);
    G.player.moving = false;
    (async () => {
      try {
        await playScene(sceneLines(ev.scenes.start, villageNames()));
        // 다 봤든 건너뛰었든 '본 것'으로 기록합니다(다시 가도 또 나오지 않게).
        await action('story', { op: 'seen', event: ev.id, scene: 'start' });
        const parts = Object.values(ev.parts).map((p) => p.label).join(' / ');
        toast(`〈${ev.title}〉 할 일: ${parts}`, 5200);
      } finally {
        playing = false;
      }
    })();
    return;
  }
}

/** 일 하나 하기 (주민에게 건넴 · 그 자리에서) */
export async function doPart(x) {
  const res = await action('story', { op: 'part', event: x.ev.id, part: x.key });
  if (!res?.story) return null;
  sfx('coin');
  toast(`${x.part.label} — 완료!${res.story.completed ? ' 이야기가 마무리됐어요' : ''}`, 3600);
  for (const h of res.story.hearts || []) onHeart(h);
  return res;
}

/** 낚시 결과에 이벤트 기록이 붙어 왔을 때(E2 B) */
export function onFishStory(st) {
  if (!st) return;
  const ev = storyDef(st.event);
  setTimeout(() => toast(`〈${ev?.title || ''}〉 ${st.label} — 완료!${st.completed ? ' 이야기가 마무리됐어요' : ''}`, 3600), 1800);
}

// ── 지역 이름 · 전환 배너 ─────────────────────────────────
export function placeName(scene) {
  const p = CFG.places || {};
  if (scene === 'village') return p.village?.name || '마을';
  if (scene === 'farm') return p.farm?.name || '우리 농장';
  return '';
}

let bannerT = null;
/** 지도 전환이 끝난 뒤(또는 접속 직후 한 번) 1.8초 동안 가운데 큰 글씨로 지역 이름. */
export function showPlaceBanner(scene) {
  const el = $('#place-banner');
  if (!el || (scene !== 'farm' && scene !== 'village')) return;
  const p = CFG.places || {};
  const short = scene === 'village' ? (p.village?.short || '마을') : (p.farm?.short || '농장');
  $('#place-banner-name').textContent = short;
  $('#place-banner-sub').textContent = scene === 'village' ? '마을' : '우리 농장';
  el.dataset.scene = scene;
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(bannerT);
  bannerT = setTimeout(() => {
    el.classList.remove('on');
    bannerT = setTimeout(() => { el.hidden = true; }, 260);
  }, 1800);
}

// ── 이야기 장식 (완료 보상) ───────────────────────────────
/** actors.drawObjects 가 정렬 목록에 더합니다. 그림이 아직 없으면 기존 그림(기둥)으로 대신하고 이름표를 붙입니다. */
export function storyDecorDraws() {
  const out = [];
  const D = CFG.storyDecor || {};
  if (G.scene === 'farm' && storyDone('E1') && D.mailbox) {
    const m = D.mailbox, spr = STORY_OBJS.mailbox || OBJS.post;
    const w = STORY_OBJS.mailbox ? 16 : 6, h = STORY_OBJS.mailbox ? 20 : 14;
    out.push({ spr, x: m.x * T + (16 - w) / 2, y: (m.y + 1) * T - h, w, h, sort: (m.y + 1) * T,
      sh: { cx: m.x * T + 8, cy: (m.y + 1) * T - 1, rx: 4, ry: 2, a: 0.22 }, kind: 'decor' });
  }
  if (G.scene === 'village' && storyDone('E4') && D.flag) {
    const f = D.flag, spr = STORY_OBJS.flag || OBJS.post;
    const w = STORY_OBJS.flag ? 16 : 6, h = STORY_OBJS.flag ? 32 : 14;
    out.push({ spr, x: f.x * T + (16 - w) / 2, y: (f.y + 1) * T - h, w, h, sort: (f.y + 1) * T,
      sh: { cx: f.x * T + 8, cy: (f.y + 1) * T - 1, rx: 4, ry: 2, a: 0.22 }, kind: 'decor' });
  }
  return out;
}

/** 다리 난간 — E2 가 끝나면 새 난간 그림(있으면)으로 바꿔 그립니다. */
export function railSprite() {
  return storyDone('E2') && STORY_OBJS.railNew ? STORY_OBJS.railNew : null;
}

/** 이름표(hud.updateLabels) */
export function storyLabels() {
  const want = [];
  const D = CFG.storyDecor || {};
  if (G.scene === 'farm' && storyDone('E1') && D.mailbox && nearPoint(D.mailbox.x * T + 8, D.mailbox.y * T + 8, 40)) {
    want.push({ id: 'mailbox', text: '콩이의 우편함', x: D.mailbox.x * T + 8, y: D.mailbox.y * T - 2 });
  }
  if (G.scene === 'village' && storyDone('E4') && D.flag && nearPoint(D.flag.x * T + 8, D.flag.y * T + 8, 56)) {
    want.push({ id: 'flag', text: '풍년 깃발', x: D.flag.x * T + 8, y: D.flag.y * T - 4 });
  }
  const sp = spotPart();
  if (sp) want.push({ id: 'spot', text: `${sp.part.verb} · ${needText(sp.part.needs)}`, x: sp.part.at.x * T + 8, y: sp.part.at.y * T - 4 });
  return want;
}

// 회관 굴뚝 연기(E3 완료) — 그림이 아니라 옅은 연기 입자 효과입니다.
const smoke = [];
let smokeAt = 0;
export function drawStoryFx(t) {
  if (G.scene !== 'village' || !storyDone('E3') || (S?.life?.hall?.stage || 0) < 1) { smoke.length = 0; return; }
  const hl = CFG.hall;
  const cx = (hl.x + hl.w * 0.72) * T, cy = hl.y * T - 6;
  if (t - smokeAt > 420) {
    smokeAt = t;
    smoke.push({ x: cx, y: cy, born: t, drift: (Math.random() - 0.3) * 0.006 });
    if (smoke.length > 10) smoke.shift();
  }
  for (const s of smoke) {
    const k = (t - s.born) / 4200;
    if (k >= 1) continue;
    const r = 2.5 + k * 6;
    ctx.fillStyle = `rgba(236,232,224,${(0.42 * (1 - k)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x + (t - s.born) * s.drift + Math.sin((t - s.born) / 700) * 2, s.y - k * 34, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ── 이야기 표시 (마을 탭) ─────────────────────────────────
export function storyTabHTML(esc) {
  const evs = storyEvents();
  if (!evs.length) return '';
  const names = Object.fromEntries((S.players || []).map((p) => [p.id, p.name]));
  const rows = evs.map((e) => {
    const ev = storyDef(e.id);
    if (!ev) return '';
    const parts = Object.entries(ev.parts).map(([k, p]) => {
      const d = e.parts[k];
      return `${d ? '✔' : '·'} ${p.label}${d ? ` (${esc(names[d.by] || '친구')})` : ''}`;
    }).join(' / ');
    const sub = e.done ? `끝 · ${ev.rewards.text}` : !e.seenStart ? `${ev.place}에 가 보면 시작돼요` : parts;
    return `<div class="row"><div class="nm"><b>〈${ev.title}〉</b> ${e.done ? '✔' : ''}<small>${esc(sub)}</small></div></div>`;
  }).join('');
  return `<h3>이야기</h3>${rows}`;
}
