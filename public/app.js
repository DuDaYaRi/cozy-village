// 포근한 마을 v17 — 도트 농장 생활 게임 (클라이언트) · 농장/마을 두 지도
import * as ART from './art.js';

const T = 16;
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

let CFG = null;
let TILES, DECOR = [], OBJS, CHARS, ICONS, CROP_ART;
let S = null;              // 서버 상태
let PLOT_MAP = new Map();
let session = null;        // { v, p, t }
const IS_MOBILE = matchMedia('(pointer: coarse)').matches || window.innerWidth < 820;
const PORTRAIT_MQ = matchMedia('(orientation: portrait)');
let rotateDismissed = false;

// 세로로 열면 가로로 돌리라는 안내를 띄웁니다 (급하면 '세로로 계속'으로 넘길 수 있어요)
function updateOrientationHint() {
  const el = document.getElementById('rotate-hint');
  if (!el) return;
  const need = IS_MOBILE && PORTRAIT_MQ.matches && !rotateDismissed;
  el.hidden = !need;
}
let zoom = 3;
let VW = window.innerWidth, VH = window.innerHeight, DPR = Math.min(2, window.devicePixelRatio || 1);
const MQ = matchMedia('(pointer: coarse)');

const G = {
  scene: 'farm',          // 'farm' | 'village' | 'house:N'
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
  chat: [],
  dust: [],
  lastStepAt: 0,
  sleeping: false,
  dream: false,
  blockedPopupAt: 0,
};

// ── v12 도구별 스윙 ────────────────────────────────────────
//  kind: chop(내려치기) · pour(물 붓기) · sweep(베기) · toss(뿌리기) · grab(수확)
const SWING = {
  hoe:     { dur: 0.44, kind: 'chop',  hit: 0.52 },
  water:   { dur: 0.58, kind: 'pour',  hit: 0.46 },
  axe:     { dur: 0.46, kind: 'chop',  hit: 0.54 },
  pickaxe: { dur: 0.50, kind: 'chop',  hit: 0.56 },
  scythe:  { dur: 0.38, kind: 'sweep', hit: 0.48 },
  seeds:   { dur: 0.32, kind: 'toss',  hit: 0.40 },
  hand:    { dur: 0.30, kind: 'grab',  hit: 0.44 },
  rod:     { dur: 0.50, kind: 'toss',  hit: 0.50 },
};
const swingOf = (tool) => SWING[tool] || SWING.hoe;

const CLK = { day: 1, minuteAt: 360, at: 0, running: false, synced: false };

// ── 서버 통신 ────────────────────────────────────────────
async function api(path, opts = {}) {
  const method = opts.method || (opts.body ? 'POST' : 'GET');
  const url = new URL(path, location.origin);
  let body = opts.body;
  if (method === 'GET') {
    if (session) { url.searchParams.set('v', session.v); url.searchParams.set('p', session.p); url.searchParams.set('t', session.t); }
  } else if (body && session) {
    body = { v: session.v, p: session.p, t: session.t, ...body };
  }
  const res = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.error) throw new Error('network');
  return data;
}

function saveSession(s) { session = s; localStorage.setItem('cozy-v6-session', JSON.stringify(s)); }
function clearSession() { session = null; localStorage.removeItem('cozy-v6-session'); }

let ws = null, wsRetry = 0, wsTimer = null;
function connectWS() {
  if (!session) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const q = new URLSearchParams({
    v: session.v, p: session.p, t: session.t,
    ch: S?.me.character || 'boy', sh: S?.me.shirt || 'blue', s: String(S?.me.slot ?? 0),
    n: S?.me.name || '',
  });
  ws = new WebSocket(`${proto}://${location.host}/ws?${q}`);
  ws.onopen = () => { wsRetry = 0; };
  ws.onclose = () => {
    ws = null;
    if (!session) return;
    wsRetry++;
    wsTimer = setTimeout(connectWS, Math.min(15000, 800 * wsRetry));
  };
  ws.onerror = () => {};
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'welcome') {
      G.peers.clear();
      for (const p of m.peers || []) G.peers.set(p.id, { ...p, rx: p.x, ry: p.y });
      applyClock(m.clock);
    } else if (m.t === 'pos') {
      const prev = G.peers.get(m.p.id);
      const p = prev || { ...m.p, rx: m.p.x, ry: m.p.y, online: true };
      const wasSwing = !!p.swinging;
      Object.assign(p, m.p);
      p.online = true;
      p.swinging = !!m.p.swing;
      if (p.swinging && !wasSwing) p.swingAt = performance.now();
      G.peers.set(p.id, p);
    } else if (m.t === 'join') {
      if (m.player.id !== S?.me.id) {
        G.peers.set(m.player.id, { ...m.player, rx: m.player.x, ry: m.player.y, online: true });
        toast(`${m.player.name} 님이 마을에 들어왔어요`);
      }
    } else if (m.t === 'leave') {
      G.peers.delete(m.id);
    } else if (m.t === 'clock') {
      applyClock(m.clock);
    } else if (m.t === 'pong') {
      applyClock(m.clock);
    } else if (m.t === 'hour') {
      G.hourPing = performance.now();
    } else if (m.t === 'state') {
      refreshStateSoon();
    } else if (m.t === 'day') {
      onNewDay(m.day, m.reason);
    } else if (m.t === 'slept') {
      if (m.mode === 'dream' && m.from !== S?.me.id) {
        // 친구가 잠들었어요 — 나도 자면 아침
        if (G.dream) setDreamText('친구가 잠들었어요. 이제 침대에서 자면 아침이 와요.');
      }
    } else if (m.t === 'chat') {
      pushChat(m.name, m.text, m.from === S?.me.id);
    } else if (m.t === 'wave') {
      const p = G.peers.get(m.from);
      if (p) p.waveUntil = performance.now() + 1400;
    }
  };
}

function sendPos(force = false) {
  if (!ws || ws.readyState !== 1) return;
  const now = performance.now();
  if (!force && now - (sendPos.last || 0) < 100) return;
  sendPos.last = now;
  const p = G.player;
  ws.send(JSON.stringify({
    t: 'pos', x: Math.round(p.x), y: Math.round(p.y), dir: p.dir,
    moving: p.moving, scene: G.scene, tool: G.tool, swing: G.swing > 0 ? 1 : 0,
  }));
}

function applyClock(c) {
  if (!c) return;
  CLK.day = c.day;
  CLK.minuteAt = c.minute;
  CLK.at = c.at;
  CLK.running = c.running;
  CLK.synced = true;
}

function clockMinute() {
  const m = CLK.minuteAt + (CLK.running ? (Date.now() - CLK.at) / 700 : 0);
  return clamp(m, 360, 1560);
}

let refreshTimer = null;
function refreshStateSoon() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    try {
      const st = await api('/api/state');
      if (st.ok) applyState(st);
    } catch { /* noop */ }
  }, 160);
}

function applyState(st) {
  const prev = S;
  S = st;
  OBS = obstaclesMap();
  PLOT_MAP = new Map(st.plots.map((p) => [key(p.gx, p.gy), p]));
  if (!G.player.placed) {
    const spawn = st.me.slot === 1 ? CFG.spawn2 : CFG.spawn;
    G.player.x = spawn.x; G.player.y = spawn.y;
    G.player.placed = true;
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
    onHallFinished({ stage: hallNow, name: def.name, unlockText: def.unlockText, effect: def.effect, ending: hallNow >= 5 });
  }
  G.stateReady = true;
  renderHUD();
  maybeShowEnding();
}

function onHallFinished(fin) {
  G.hallShown = G.hallShown || {};
  if (G.hallShown[fin.stage]) return;
  G.hallShown[fin.stage] = true;
  showLevelUp(`회관 ${fin.stage}단계 완성!`, `${fin.unlockText} · ${fin.effect}`, 'hall');
  if (fin.ending) setTimeout(() => showEnding(), 2400);
}

// ── v17 엔딩 — 마을 축제 ─────────────────────────────────
let endingEl = null;
function endingKey() { return `cozy-v17-ending-${session?.v || ''}-${session?.p || ''}`; }
function maybeShowEnding() {
  if (!S?.life?.hall?.done || G.endingAuto) return;
  if (localStorage.getItem(endingKey())) return;
  G.endingAuto = true;
  setTimeout(() => showEnding(), 600);
}

function showEnding(replay = false) {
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
  if (!replay) localStorage.setItem(endingKey(), '1');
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

// ── 사운드 ───────────────────────────────────────────────
let AC = null, muted = localStorage.getItem('cozy-v6-mute') === '1';
function audio() {
  if (!AC) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    AC = new Ctx();
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type = 'square', vol = 0.04, to = null) {
  const ac = audio();
  if (!ac) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ac.currentTime);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start(); o.stop(ac.currentTime + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, freq, vol = 0.05, type = 'lowpass') {
  const ac = audio();
  if (!ac) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start();
  src.stop(ac.currentTime + dur);
}
const SFX = {
  step: () => noise(0.05, 500, 0.025),
  hoe: () => { noise(0.09, 700, 0.05); tone(110, 0.1, 'sine', 0.05, 70); },
  water: () => noise(0.25, 1600, 0.045, 'highpass'),
  chop: () => { noise(0.1, 900, 0.06); tone(160, 0.12, 'square', 0.035, 90); },
  pick: () => { tone(880, 0.07, 'triangle', 0.05, 620); noise(0.05, 2400, 0.03, 'highpass'); },
  scythe: () => noise(0.16, 1800, 0.04, 'bandpass'),
  harvest: () => { tone(520, 0.09, 'sine', 0.05, 880); setTimeout(() => tone(780, 0.08, 'sine', 0.04, 1040), 70); },
  door: () => { tone(240, 0.09, 'square', 0.04, 180); setTimeout(() => tone(160, 0.12, 'square', 0.035, 120), 90); },
  ui: () => tone(660, 0.05, 'square', 0.03),
  error: () => tone(180, 0.12, 'sawtooth', 0.03),
  sleep: () => { tone(392, 0.5, 'sine', 0.03, 262); setTimeout(() => tone(330, 0.6, 'sine', 0.025, 196), 220); },
  swing: () => noise(0.07, 2600, 0.022, 'highpass'),
  thunk: () => { noise(0.1, 420, 0.07); tone(96, 0.11, 'sine', 0.06, 62); },
  splash: () => { noise(0.3, 2200, 0.05, 'highpass'); setTimeout(() => noise(0.22, 1500, 0.03, 'highpass'), 90); },
  coin: () => { tone(1180, 0.05, 'square', 0.025); setTimeout(() => tone(1560, 0.05, 'square', 0.02), 55); },
  levelup: () => {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.05), i * 85));
  },
  upgrade: () => {
    noise(0.12, 900, 0.05);
    [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.035), 60 + i * 80));
  },
};
function sfx(name) { if (!muted && SFX[name]) SFX[name](); }

// ── 충돌 · 지도 ─────────────────────────────────────────
const SOLID = { farm: new Set(), village: new Set() };
function key(x, y) { return x + ',' + y; }
const isMap = (s = G.scene) => s === 'farm' || s === 'village';
const mapOf = (s = G.scene) => CFG.maps[s];
const sceneOfPeer = (peer) => (peer.scene === 'world' || !peer.scene ? 'farm' : peer.scene);

function buildCollision() {
  for (const [name, m] of Object.entries(CFG.maps)) buildMapCollision(SOLID[name] = new Set(), m);
}

function buildMapCollision(solidSet, m) {
  for (const o of m.objects) {
    if (['house', 'shop', 'npc-house', 'hall'].includes(o.type)) {
      for (let x = o.x; x < o.x + o.w; x++) for (let y = o.y; y < o.y + o.h; y++) solidSet.add(key(x, y));
    } else if (o.type === 'board') {
      for (let x = o.x; x < o.x + (o.w || 2); x++) solidSet.add(key(x, o.y));
    } else if (o.type === 'bench') {
      solidSet.add(key(o.x, o.y)); solidSet.add(key(o.x + 1, o.y));
    } else if (o.type === 'fountain') {
      for (let x = o.x; x < o.x + 3; x++) for (let y = o.y; y < o.y + 3; y++) solidSet.add(key(x, y));
    } else if (o.type === 'stall') {
      for (let x = o.x; x < o.x + 2; x++) for (let y = o.y; y < o.y + 2; y++) solidSet.add(key(x, y));
    } else {
      solidSet.add(key(o.x, o.y));
    }
  }
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.w; x++) {
      const c = m.ground[y][x];
      if (c === '#' || c === '~') solidSet.add(key(x, y));
    }
  }
}

function obstaclesMap() {
  const m = new Map();
  for (const o of S?.obstacles || []) m.set(key(o.gx, o.gy), o.kind);
  return m;
}
let OBS = new Map();

function interiorOf(s = G.scene) { return CFG.interiors[Number(String(s).split(':')[1]) || 0]; }
function sceneGround(s = G.scene) { return isMap(s) ? mapOf(s).ground : interiorOf(s).ground; }
function sceneW(s = G.scene) { return isMap(s) ? mapOf(s).w : interiorOf(s).w; }
function sceneH(s = G.scene) { return isMap(s) ? mapOf(s).h : interiorOf(s).h; }

/** 농장 절임통 칸 번호 (없으면 -1) */
function jarSlotAt(gx, gy) {
  const n = S?.life?.jars?.count || 0;
  for (let i = 0; i < n; i++) {
    const j = CFG.jarSlots[i];
    if (j && j.x === gx && j.y === gy) return i;
  }
  return -1;
}

function solidAt(gx, gy, s = G.scene) {
  if (gx < 0 || gy < 0 || gx >= sceneW(s) || gy >= sceneH(s)) return true;
  const c = sceneGround(s)[gy][gx];
  if (c === '#' || c === '~' || c === 'w') return true;
  if (isMap(s)) {
    if (SOLID[s].has(key(gx, gy))) return true;
    if (s === 'farm' && (OBS.has(key(gx, gy)) || jarSlotAt(gx, gy) >= 0)) return true;
  } else {
    const idx = Number(s.split(':')[1]) || 0;
    // 침대 (2,3)~(3,4)
    if (gx >= 2 && gx <= 3 && gy >= 3 && gy <= 4) return true;
    if (idx < 0) return true;
  }
  return false;
}

function canStand(x, y) {
  const x0 = x - 5, x1 = x + 5, y0 = y - 8, y1 = y + 2;
  for (let gy = Math.floor(y0 / T); gy <= Math.floor((y1 - 0.01) / T); gy++) {
    for (let gx = Math.floor(x0 / T); gx <= Math.floor((x1 - 0.01) / T); gx++) {
      if (solidAt(gx, gy)) return false;
    }
  }
  return true;
}

function tileOfFeet(x = G.player.x, y = G.player.y) {
  return { gx: Math.floor(x / T), gy: Math.floor((y - 2) / T) };
}

function targetTile() {
  const f = tileOfFeet();
  const d = G.player.dir;
  return {
    gx: f.gx + (d === 'left' ? -1 : d === 'right' ? 1 : 0),
    gy: f.gy + (d === 'up' ? -1 : d === 'down' ? 1 : 0),
  };
}

// ── BFS 길찾기 ──────────────────────────────────────────
function findPath(sx, sy, tx, ty, s = G.scene) {
  if (sx === tx && sy === ty) return [];
  const W = sceneW(s), H = sceneH(s);
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return null;
  const start = sy * W + sx, goal = ty * W + tx;
  const prev = new Int32Array(W * H).fill(-1);
  const seen = new Uint8Array(W * H);
  const q = [start];
  seen[start] = 1;
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let iter = 0;
  while (head < q.length && iter++ < 9000) {
    const cur = q[head++];
    if (cur === goal) break;
    const cx = cur % W, cy = Math.floor(cur / W);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (seen[ni] || solidAt(nx, ny, s)) continue;
      seen[ni] = 1;
      prev[ni] = cur;
      q.push(ni);
    }
  }
  if (!seen[goal]) return null;
  const out = [];
  let cur = goal;
  while (cur !== start && cur !== -1) {
    out.push({ gx: cur % W, gy: Math.floor(cur / W) });
    cur = prev[cur];
  }
  return out.reverse();
}

// ── NPC ─────────────────────────────────────────────────
function initNPCs() {
  G.npcs = Object.entries(CFG.villagers).map(([id, v]) => {
    const spot = v.spots[v.schedule[0].spot];
    return {
      id, name: v.name, role: v.role, look: v.look, lines: v.lines, schedule: v.schedule, spots: v.spots,
      x: spot.x * T + 8, y: spot.y * T + 12, dir: spot.dir || 'down',
      spot: v.schedule[0].spot, path: [], moving: false, anim: 0,
      bubble: null, bubbleAt: 0, idleAt: performance.now() + Math.random() * 2000,
    };
  });
}

function npcSpotFor(v, minute) {
  const m = clamp(minute, 360, 1559);
  for (const e of v.schedule) if (m >= e.from && m < e.to) return e.spot;
  return v.schedule[v.schedule.length - 1].spot;
}

function updateNPCs(dt) {
  const minute = clockMinute();
  for (const n of G.npcs) {
    const want = npcSpotFor(n, minute);
    if (want !== n.spot) {
      n.spot = want;
      const sp = n.spots[want];
      const start = tileOfFeet(n.x, n.y);
      const path = findPath(start.gx, start.gy, sp.x, sp.y, 'village');
      n.path = path || [];
      n.moving = n.path.length > 0;
      if (!path) {
        n.x = sp.x * T + 8; n.y = sp.y * T + 12; n.moving = false;
      }
    }
    if (n.path.length) {
      const next = n.path[0];
      const tx = next.gx * T + 8, ty = next.gy * T + 12;
      const dx = tx - n.x, dy = ty - n.y;
      const dist = Math.hypot(dx, dy);
      const spd = 30 * dt;
      if (dist <= spd) {
        n.x = tx; n.y = ty;
        n.path.shift();
      } else {
        n.x += (dx / dist) * spd;
        n.y += (dy / dist) * spd;
        n.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      }
      n.moving = true;
      n.anim += dt * 6;
    } else {
      n.moving = false;
      n.dir = n.spots[n.spot]?.dir || n.dir;
      n.anim += dt * 1.4;
    }
  }
}

// ── 플레이어 이동 ────────────────────────────────────────
const keys = new Set();
let joy = { x: 0, y: 0, active: false };

function movePlayer(dt) {
  const p = G.player;
  let dx = 0, dy = 0;
  if (keys.has('left')) dx -= 1;
  if (keys.has('right')) dx += 1;
  if (keys.has('up')) dy -= 1;
  if (keys.has('down')) dy += 1;
  if (joy.active) { dx += joy.x; dy += joy.y; }
  if (G.walkPath.length && !dx && !dy) {
    const n = G.walkPath[0];
    const tx = n.gx * T + 8, ty = n.gy * T + 12;
    const ddx = tx - p.x, ddy = ty - p.y;
    if (Math.hypot(ddx, ddy) < 3) G.walkPath.shift();
    else { dx = ddx; dy = ddy; }
  }
  const mag = Math.hypot(dx, dy);
  if (mag > 0.15) {
    if (mag > 1) { dx /= mag; dy /= mag; }
    const speed = (keys.has('shift') ? 92 : 66) * dt;
    const mx = dx * speed, my = dy * speed;

    if (Math.abs(dx) > 0.25) p.dir = dx > 0 ? 'right' : 'left';
    if (Math.abs(dy) > 0.55 && Math.abs(dy) >= Math.abs(dx)) p.dir = dy > 0 ? 'down' : 'up';

    let moved = false;
    if (mx && canStand(p.x + mx, p.y)) { p.x += mx; moved = true; }
    if (my && canStand(p.x, p.y + my)) { p.y += my; moved = true; }
    if (!moved && mx && my) {
      // 모서리에 걸리면 옆으로 살짝 비켜서 미끄러집니다.
      for (const s of [1, -1]) {
        if (canStand(p.x + mx * 0.5, p.y + s * 4) && canStand(p.x, p.y + s * 4)) {
          p.x += mx * 0.35; p.y += s * 2.2; moved = true; break;
        }
      }
    }
    p.moving = moved;
    if (moved) {
      // 한 걸음 주기를 약 0.5초로 — 4프레임이 눈에 보이게 흐릅니다
      p.anim += dt * ((keys.has('shift') ? 92 : 66) / 8.4);
      const now = performance.now();
      if (now - G.lastStepAt > 380) { G.lastStepAt = now; sfx('step'); }
      if (Math.random() < dt * 2) spawnDust(p.x, p.y + 1);
    }
  } else {
    p.moving = false;
    p.anim += dt * 1.2;
  }
  if (G.walkPath.length && Math.hypot(G.walkPath[0].gx * T + 8 - p.x, G.walkPath[0].gy * T + 12 - p.y) < 4) {
    G.walkPath.shift();
  }
  // 집안 문 앞까지 걸어가면 밖으로 나갑니다.
  if (!isMap()) {
    const idx = Number(G.scene.split(':')[1]) || 0;
    const f = tileOfFeet();
    if (f.gx === 6 && f.gy === 8) leaveHouse(idx);
    return;
  }
  // 큰길 끝까지 걸어가면 옆 지도로 넘어갑니다 (농장 ↔ 마을)
  const w = mapOf().warp;
  if (w && p.moving) {
    const f = tileOfFeet();
    const past = w.edge === 'east' ? f.gx >= w.x : f.gx <= w.x;
    if (past && w.rows.includes(f.gy)) {
      goScene(w.to, w.tx * T + 8, p.y, w.edge === 'east' ? 'right' : 'left');
    }
  }
}

// ── 지도 넘어가기 (페이드) ─────────────────────────────
let fadeEl = null;
function goScene(scene, x, y, dir) {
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
    if (scene === 'village' && !G.seenVillageHint) {
      G.seenVillageHint = true;
      toast('마을에 왔어요! 회관(북쪽)과 의뢰 게시판(광장 위)을 둘러봐요');
    }
  }, 220);
}

function spawnDust(x, y) {
  if (G.dust.length > 26) return;
  G.dust.push({ x: x + (Math.random() * 6 - 3), y, life: 0.35, t: 0 });
}

function updateDust(dt) {
  for (const d of G.dust) { d.t += dt; d.y -= dt * 5; }
  G.dust = G.dust.filter((d) => d.t < d.life);
}

// ── 카메라 ──────────────────────────────────────────────
function setCamera(dt) {
  const p = G.player;
  const viewW = VW / zoom, viewH = VH / zoom;
  const mapW = sceneW() * T, mapH = sceneH() * T;
  let tx = p.x - viewW / 2, ty = p.y - 20 - viewH / 2;
  tx = clamp(tx, 0, Math.max(0, mapW - viewW));
  ty = clamp(ty, 0, Math.max(0, mapH - viewH));
  if (!G.cam.init) { G.cam.x = tx; G.cam.y = ty; G.cam.init = true; }
  else {
    G.cam.x = lerp(G.cam.x, tx, Math.min(1, dt * 8));
    G.cam.y = lerp(G.cam.y, ty, Math.min(1, dt * 8));
  }
}

function screenToWorld(clientX, clientY) {
  return { x: clientX / zoom + G.cam.x, y: clientY / zoom + G.cam.y };
}

// ── 렌더 ────────────────────────────────────────────────
const canvas = $('#game');
const ctx = canvas.getContext('2d');

function resize() {
  VW = window.innerWidth; VH = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(VW * DPR);
  canvas.height = Math.floor(VH * DPR);
  const target = Math.max(2, Math.round(VW / (T * 17)));
  const fitV = Math.max(2, Math.floor(VH / (T * 9)));
  zoom = Math.max(2, Math.min(6, Math.min(target, fitV)));
  ctx.imageSmoothingEnabled = false;
}

// ── v13 바닥: 주기 시트에서 이 칸의 16×16 조각을 그립니다 ─────────
// 시트가 이어지는 주기 텍스처라 옆 칸과 자연스럽게 연결됩니다.
function drawTile(g, x, y, offY = 0) {
  if (!g || !g.img) return;
  const n = g.n || 1;
  const sx = ((((x % n) + n) % n) * T);
  const sy = (((((y % n) + n) % n) * T) + offY) % g.img.height;
  ctx.drawImage(g.img, sx, sy, T, T, x * T, y * T, T, T);
}

function vhash(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  return (((n ^ (n >>> 16)) >>> 0) % 1000003) / 1000003;
}

function decal(x, y, seed, list, chance, spread = 4) {
  if (!DECOR || !DECOR.length) return;
  if (vhash(x, y, seed) > chance) return;
  const d = DECOR[Math.floor(vhash(x, y, seed + 1) * DECOR.length) % DECOR.length];
  if (!d) return;
  const dx = Math.round(vhash(x, y, seed + 2) * spread * 2 - spread);
  const dy = Math.round(vhash(x, y, seed + 3) * spread * 1.4 - spread * 0.5);
  ctx.drawImage(d, Math.round(x * T + dx), Math.round(y * T + dy));
}

// ── v14 바닥 경계 자동 타일링 ────────────────────────────
// 돌길·광장·모래는 이웃 8칸을 보고 바깥 모서리를 둥글게 다듬고, 경계에는 그 자리 잔디
// 끝단이 1~2px 스며들게 그립니다. 16×16 격자 그대로 칼같이 끊기던 절단선을 없앱니다.
const EDGE_CHARS = new Set([':', '=', 's']);
const EDGE_PAD = 2;
const EDGE_SIZE = T + EDGE_PAD * 2;
const EDGE_CACHE = new Map();
const PIX_CACHE = new Map();

function sheetPixels(kind) {
  if (PIX_CACHE.has(kind)) return PIX_CACHE.get(kind);
  const tile = TILES && TILES[kind];
  let out = null;
  if (tile && tile.img) {
    const c = document.createElement('canvas');
    c.width = tile.img.width;
    c.height = tile.img.height;
    const cx2 = c.getContext('2d', { willReadFrequently: true });
    cx2.imageSmoothingEnabled = false;
    cx2.drawImage(tile.img, 0, 0);
    out = { w: c.width, h: c.height, data: cx2.getImageData(0, 0, c.width, c.height).data };
  }
  PIX_CACHE.set(kind, out);
  return out;
}

// 월드 픽셀 좌표 → 주기 시트 안의 픽셀 인덱스 (칸마다 (x%n, y%n) 조각을 쓰는 규칙과 같습니다)
function texIndex(s, wx, wy) {
  if (!s) return -1;
  const n = Math.max(1, Math.round(s.w / T));
  const gx = Math.floor(wx / T), gy = Math.floor(wy / T);
  const sx = (((((gx % n) + n) % n) * T + (wx - gx * T)) % s.w + s.w) % s.w;
  const sy = (((((gy % n) + n) % n) * T + (wy - gy * T)) % s.h + s.h) % s.h;
  return (sy * s.w + sx) * 4;
}

function edgeNoise(t, seed) {
  const i = Math.floor(t), f = t - i;
  const a = vhash(i, seed, 17), b = vhash(i + 1, seed, 17);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

function edgeComposite(x, y, ch) {
  const ck = `${G.scene}|${x},${y}`;
  const hit = EDGE_CACHE.get(ck);
  if (hit) return hit;
  const stone = ch === ':' || ch === '=';
  const kind = ch === ':' ? 'path' : ch === '=' ? 'plaza' : 'sand';
  const otherCh = stone ? (ch === ':' ? '=' : ':') : null;
  const sameCh = stone ? (c) => c === ':' || c === '=' : (c) => c === 's';
  const g = sceneGround();
  const at = (dx, dy) => {
    const row = g[y + dy];
    if (!row) return '#';
    const v = row[x + dx];
    return v === undefined ? '#' : v;
  };
  const nN = at(0, -1), nE = at(1, 0), nS = at(0, 1), nW = at(-1, 0);
  const oN = !sameCh(nN), oE = !sameCh(nE), oS = !sameCh(nS), oW = !sameCh(nW);
  const gapNE = !sameCh(at(1, -1)), gapNW = !sameCh(at(-1, -1));
  const gapSE = !sameCh(at(1, 1)), gapSW = !sameCh(at(-1, 1));

  const cv = document.createElement('canvas');
  cv.width = EDGE_SIZE; cv.height = EDGE_SIZE;
  const cx2 = cv.getContext('2d', { willReadFrequently: true });
  const img = cx2.createImageData(EDGE_SIZE, EDGE_SIZE);
  const out = img.data;

  const sheet = sheetPixels(kind);
  const altSheet = otherCh ? sheetPixels(otherCh) : null;
  const grassSheet = sheetPixels('grass');

  // 폭 1칸짜리 길은 양쪽 테두리가 함께 깎이면 길이 끊겨 보입니다 — 좁은 축은 흔들림을 줄입니다
  const ampY = oN && oS ? 0.9 : 2.5;
  const ampX = oE && oW ? 0.9 : 2.5;
  const ragged = (base, amp, seed) => (t) =>
    base + amp * edgeNoise(t * 0.12, seed) + amp * 0.45 * edgeNoise(t * 0.45, seed + 3);
  const fN = ragged(0.15, ampY, 11);
  const fS = ragged(0.15, ampY, 12);
  const fW = ragged(0.15, ampX, 13);
  const fE = ragged(0.15, ampX, 14);
  const rad = (a, b, seed) => 3.8 + 1.9 * vhash(x * 5 + a, y * 5 + b, seed);
  const rNW = rad(0, 0, 31), rNE = rad(1, 0, 32), rSW = rad(0, 1, 33), rSE = rad(1, 1, 34);

  for (let v = 0; v < T; v++) {
    const rowBase = (v + EDGE_PAD) * EDGE_SIZE + EDGE_PAD;
    const cvv = v + 0.5;
    for (let u = 0; u < T; u++) {
      const cuu = u + 0.5;
      const o = (rowBase + u) * 4;
      const wx = x * T + u, wy = y * T + v;
      const dN = oN ? cvv - fN(wx) : 1e9;
      const dS = oS ? (T - fS(wx)) - cvv : 1e9;
      const dW = oW ? cuu - fW(wy) : 1e9;
      const dE = oE ? (T - fE(wy)) - cuu : 1e9;
      const dIn = Math.min(dN, dS, dW, dE);
      let inside = dIn > 0;
      // 볼록 모서리는 둥글게
      if (inside && oN && oW && cuu < rNW && cvv < rNW && Math.hypot(rNW - cuu, rNW - cvv) > rNW) inside = false;
      if (inside && oN && oE && cuu > T - rNE && cvv < rNE && Math.hypot(cuu - (T - rNE), rNE - cvv) > rNE) inside = false;
      if (inside && oS && oW && cuu < rSW && cvv > T - rSW && Math.hypot(rSW - cuu, cvv - (T - rSW)) > rSW) inside = false;
      if (inside && oS && oE && cuu > T - rSE && cvv > T - rSE && Math.hypot(cuu - (T - rSE), cvv - (T - rSE)) > rSE) inside = false;
      // 오목 모서리(대각선만 잔디)는 잔디가 파고든 자리만큼 둥글게 파냅니다
      if (inside) {
        const rn = 2.3;
        if (!oN && !oW && gapNW && cuu < rn && cvv < rn && Math.hypot(cuu, cvv) < rn) inside = false;
        if (!oN && !oE && gapNE && cuu > T - rn && cvv < rn && Math.hypot(cuu - T, cvv) < rn) inside = false;
        if (!oS && !oW && gapSW && cuu < rn && cvv > T - rn && Math.hypot(cuu, cvv - T) < rn) inside = false;
        if (!oS && !oE && gapSE && cuu > T - rn && cvv > T - rn && Math.hypot(cuu - T, cvv - T) < rn) inside = false;
      }
      if (!inside) {
        // 남·동쪽 바깥으로만 부드러운 접지 그림자
        let sh = 0;
        if (oS) sh = Math.max(sh, -dS / 1.6);
        if (oE) sh = Math.max(sh, -dE / 1.6);
        if (sh > 0 && sh < 1) {
          const a = Math.round((1 - sh) * 62);
          if (a > 4) { out[o] = 54; out[o + 1] = 41; out[o + 2] = 27; out[o + 3] = a; }
        }
        continue;
      }
      let si = texIndex(sheet, wx, wy);
      let src = sheet;
      // 광장 ↔ 길은 톤이 같아졌지만 무늬가 달라, 만나는 자리를 디더로 섞습니다
      if (altSheet) {
        let w = 0;
        if (nN === otherCh) w = Math.max(w, 1 - cvv / 6);
        if (nS === otherCh) w = Math.max(w, 1 - (T - cvv) / 6);
        if (nW === otherCh) w = Math.max(w, 1 - cuu / 6);
        if (nE === otherCh) w = Math.max(w, 1 - (T - cuu) / 6);
        if (w > 0 && vhash(wx, wy, 91) < w * w * 0.9) { si = texIndex(altSheet, wx, wy); src = altSheet; }
      }
      let r = src.data[si], gg = src.data[si + 1], b = src.data[si + 2];
      // 가장 가까운 바깥 칸이 잔디면, 그 자리 잔디색으로 테두리를 덮습니다
      let nearCh, along, nk;
      if (dN <= dS && dN <= dW && dN <= dE) { nearCh = nN; along = wx; nk = [0, -1]; }
      else if (dS <= dW && dS <= dE) { nearCh = nS; along = wx; nk = [0, 1]; }
      else if (dW <= dE) { nearCh = nW; along = wy; nk = [-1, 0]; }
      else { nearCh = nE; along = wy; nk = [1, 0]; }
      const grassNear = nearCh === '.' || nearCh === ',' || nearCh === ';';
      if (grassNear && dIn < 5.2) {
        // 잔디가 돌 테두리를 덮는 깊이 — 가장자리를 따라 부드러운 덩어리 + 1px 잔결
        const lobeAmp = (nk[0] ? ampX : ampY) * 0.92;
        const lobe = 0.12 + lobeAmp * edgeNoise(along * 0.14 + (x + y) * 0.9, 41);
        const over = lobe + (vhash(wx, wy, 23) < 0.3 ? 0.55 : 0);
        if (dIn < over) {
          // 덮는 픽셀은 바로 옆 잔디 칸의 같은 자리 색을 씁니다 — 이웃 잔디와 톤이 이어지도록
          const gi = texIndex(grassSheet, wx - nk[0] * T, wy - nk[1] * T);
          r = grassSheet.data[gi]; gg = grassSheet.data[gi + 1]; b = grassSheet.data[gi + 2];
        } else if (dIn < over + 1.2) {
          r *= 0.86; gg *= 0.86; b *= 0.84;
        }
      } else if (dIn < 1.2) {
        r *= 0.88; gg *= 0.88; b *= 0.86;
      }
      out[o] = r; out[o + 1] = gg; out[o + 2] = b; out[o + 3] = 255;
    }
  }
  cx2.putImageData(img, 0, 0);
  EDGE_CACHE.set(ck, cv);
  return cv;
}

// 바닥 시트의 한 변 띠만 그립니다 (경계가 깎인 자리 밑에 이웃 바닥이 비치도록)
function drawTileStrip(g, x, y, dx, dy, d = 3) {
  if (!g || !g.img) return;
  const n = g.n || 1;
  const sx = ((((x % n) + n) % n) * T);
  const sy = ((((y % n) + n) % n) * T);
  let sX = sx, sY = sy, w = T, h = T;
  let dX = x * T, dY = y * T;
  if (dy < 0) { h = d; }
  else if (dy > 0) { sY = sy + T - d; dY = y * T + T - d; h = d; }
  else if (dx < 0) { w = d; }
  else if (dx > 0) { sX = sx + T - d; dX = x * T + T - d; w = d; }
  ctx.drawImage(g.img, sX, sY, w, h, dX, dY, w, h);
}

// 돌길·광장·모래 칸을 경계 합성 타일로 그리고, 테두리에 풀포기를 얹습니다
function drawEdgeGround(x0, y0, x1, y1) {
  const g = sceneGround();
  const at = (x, y, dx, dy) => {
    const row = g[y + dy];
    if (!row) return '#';
    const v = row[x + dx];
    return v === undefined ? '#' : v;
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      if (!EDGE_CHARS.has(ch)) continue;
      const stone = ch !== 's';
      const same = stone ? (c) => c === ':' || c === '=' : (c) => c === 's';
      let solid = true;
      for (let dy = -1; dy <= 1 && solid; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!same(at(x, y, dx, dy))) { solid = false; break; }
        }
      }
      if (solid) {
        drawTile(ch === ':' ? TILES.path : ch === '=' ? TILES.plaza : TILES.sand, x, y);
        continue;
      }
      // 깎여 나간 테두리 밑으로 옆 바닥이 이어져 보이도록 먼저 깔아 둡니다
      drawTile(TILES.grass, x, y);
      for (const [ddx, ddy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const c = at(x, y, ddx, ddy);
        if (same(c)) continue;
        const strip = c === '~' ? TILES.water : c === 's' ? TILES.sand
          : c === 'B' ? TILES.bridge : c === '#' ? TILES.cliff : null;
        if (strip) drawTileStrip(strip, x, y, ddx, ddy, 3);
      }
      ctx.drawImage(edgeComposite(x, y, ch), x * T - EDGE_PAD, y * T - EDGE_PAD);
    }
  }
  if (!DECOR || DECOR.length < 2) return;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      if (ch !== ':' && ch !== '=') continue;
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const c = at(x, y, dx, dy);
        if (!(c === '.' || c === ',' || c === ';')) continue;
        if (vhash(x * 3 + dx, y * 5 + dy, 51) > 0.22) continue;
        const d = DECOR[[0, 1, 7][Math.floor(vhash(x * 7 + dx, y * 3 + dy, 52) * 3) % 3]];
        if (!d) continue;
        const along = 2 + Math.round(vhash(x + dx * 3, y + dy * 5, 53) * (T - 6));
        const px = dx ? (dx > 0 ? (x + 1) * T : x * T) : x * T + along;
        const py = dy ? (dy > 0 ? (y + 1) * T : y * T) : y * T + along;
        ctx.drawImage(d, Math.round(px - 6), Math.round(py - 10));
      }
    }
  }
}

function drawGround(now) {
  const g = sceneGround();
  const x0 = Math.max(0, Math.floor(G.cam.x / T) - 1);
  const y0 = Math.max(0, Math.floor(G.cam.y / T) - 1);
  const x1 = Math.min(sceneW() - 1, Math.ceil((G.cam.x + VW / zoom) / T) + 1);
  const y1 = Math.min(sceneH() - 1, Math.ceil((G.cam.y + VH / zoom) / T) + 1);
  const wave = (Math.floor(now / 620) % 2) * 3;
  // 1패스 — 잔디·물·다리·절벽·마루 (돌길·광장·모래는 2패스에서 경계를 다듬어 그립니다)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      const plot = G.scene === 'farm' ? PLOT_MAP.get(key(x, y)) : null;
      const wild = !plot && isMap();
      switch (ch) {
        case ',':
          drawTile(TILES.grass, x, y);
          if (wild) {
            const d = DECOR && DECOR[2 + Math.floor(vhash(x, y, 31) * 3)];
            if (d) ctx.drawImage(d, x * T - 1, y * T - 2);
          }
          break;
        case ';':
          // 마른 풀 — 타일 색을 바꾸는 대신 마른 풀포기를 얹어 사각 경계가 보이지 않게
          drawTile(TILES.grass, x, y);
          if (wild && DECOR && DECOR[8]) {
            ctx.drawImage(DECOR[8], Math.round(x * T + vhash(x, y, 41) * 7), y * T + 2);
            if (vhash(x, y, 43) > 0.45) ctx.drawImage(DECOR[8], Math.round(x * T + vhash(x, y, 44) * 7), y * T + 5);
          }
          break;
        case ':': case '=': case 's': break;   // 2패스에서 그립니다
        case '~': drawTile(TILES.water, x, y, wave); break;
        case 'B':
          drawTile(TILES.bridge, x, y);
          // 다리 양쪽 난간 — 위/아래가 다리가 아닌 칸에만 기둥과 가로대를 얹습니다
          {
            const up = g[y - 1] && g[y - 1][x] === 'B';
            const dn = g[y + 1] && g[y + 1][x] === 'B';
            const railY = !up ? y * T : (!dn ? y * T + T - 3 : null);
            if (railY != null) {
              ctx.fillStyle = '#4b3524';
              ctx.fillRect(x * T, railY, T, 3);
              ctx.fillStyle = '#8a6a48';
              ctx.fillRect(x * T, railY, T, 1);
              ctx.fillStyle = '#5c422c';
              ctx.fillRect(x * T + 2, railY + 1, 2, 2);
              ctx.fillRect(x * T + T - 4, railY + 1, 2, 2);
            }
          }
          break;
        case '#': drawTile(TILES.cliff, x, y); break;
        case 'f': drawTile(TILES.floor, x, y); break;
        case 'w': drawTile(TILES.wall, x, y); break;
        default:
          drawTile(TILES.grass, x, y);
          if (wild) decal(x, y, 71, 0, 0.13, 5);
      }
      // 농장 밭 표시
      if (plot) {
        drawTile(plot.watered ? TILES.watered : TILES.tilled, x, y);
        if (plot.item && CROP_ART[plot.item]) {
          const crop = CFG.crops[plot.item];
          const st = plot.ready ? 3 : plot.growth <= 0 ? 0 : plot.growth < crop.growDays - 1 ? 1 : 2;
          ctx.drawImage(CROP_ART[plot.item][st], x * T, y * T);
          if (plot.ready) {
            const tw = (Math.sin(now / 260 + x + y) + 1) / 2;
            ctx.fillStyle = `rgba(255,255,200,${0.22 + tw * 0.3})`;
            ctx.fillRect(x * T + 6, y * T + 2, 2, 2);
            ctx.fillRect(x * T + 11, y * T + 6, 1, 1);
          }
        }
      }
    }
  }
  // 2패스 — 돌길·광장·모래: 이웃을 보고 모서리를 둥글게, 경계에 잔디 끝단을 얹습니다
  drawEdgeGround(x0, y0, x1, y1);
  // 집안 러그
  if (!isMap()) {
    const rx = 5 * T, ry = 5 * T;
    ctx.fillStyle = '#b4736a';
    ctx.fillRect(rx, ry, 4 * T, 2 * T);
    ctx.fillStyle = '#d9958a';
    ctx.fillRect(rx + 2, ry + 2, 4 * T - 4, 2 * T - 4);
    ctx.fillStyle = '#e8b5a8';
    ctx.fillRect(rx + 6, ry + 6, 4 * T - 12, 2 * T - 12);
  }
}

function objAnchor(o) {
  const bottomFit = (spr, ox, oy) => ({
    spr, x: ox * T + Math.round((o.w * T - spr.width) / 2),
    y: (oy + o.h) * T - spr.height, w: spr.width, h: spr.height, sort: (oy + o.h) * T,
    sh: { cx: ox * T + (o.w * T) / 2, cy: (oy + o.h) * T - 2, rx: Math.round((o.w * T) / 2) + 3, ry: 4, a: 0.20 },
  });
  switch (o.type) {
    case 'house': return bottomFit(o.roof === 'blue' ? OBJS.houseBlue : OBJS.houseRed, o.x, o.y);
    case 'shop': return bottomFit(OBJS.shop, o.x, o.y);
    case 'hall': return bottomFit((S?.life?.hall?.stage || 0) >= 1 && OBJS.hall ? OBJS.hall : (OBJS.hallRuin || OBJS.shop), o.x, o.y);
    case 'board': return OBJS.board ? {
      spr: OBJS.board, x: o.x * T, y: (o.y + 1) * T - 28, w: 32, h: 28, sort: (o.y + 1) * T,
      sh: { cx: o.x * T + 16, cy: (o.y + 1) * T - 1, rx: 14, ry: 3, a: 0.22 },
    } : null;
    case 'npc-house': {
      const spr = o.id === 'momo' ? OBJS.npcHouseB : o.id === 'bori' ? OBJS.npcHouseC : OBJS.npcHouse;
      return bottomFit(spr, o.x, o.y);
    }
    case 'bin': return { spr: OBJS.bin, x: o.x * T - 4, y: (o.y + 1) * T - 24, w: 24, h: 24, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 10, ry: 3, a: 0.24 } };
    case 'tree': return {
      spr: Math.abs(o.x * 7 + o.y) % 5 === 0 ? OBJS.blossom : OBJS.tree,
      x: o.x * T + 8 - 23, y: (o.y + 1) * T - 64, w: 46, h: 64, sort: (o.y + 1) * T,
      sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 3, rx: 12, ry: 4, a: 0.24 },
    };
    case 'rock': return { spr: OBJS.rock, x: o.x * T, y: o.y * T + 2, w: 16, h: 14, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 7, ry: 3, a: 0.22 } };
    case 'bench': return { spr: OBJS.bench, x: o.x * T, y: o.y * T + 2, w: 32, h: 14, sort: (o.y + 1) * T, sh: { cx: o.x * T + 16, cy: (o.y + 1) * T - 1, rx: 15, ry: 3, a: 0.22 } };
    case 'lamp': return { spr: OBJS.lamp, x: o.x * T, y: o.y * T, w: 16, h: 16, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 4, ry: 2, a: 0.24 } };
    case 'pot': return { spr: OBJS.pot, x: o.x * T + 1, y: o.y * T + 2, w: 14, h: 14, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 5, ry: 2, a: 0.22 } };
    case 'sign': return { spr: OBJS.sign, x: o.x * T, y: o.y * T, w: 16, h: 16, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 4, ry: 2, a: 0.22 } };
    case 'post': return { spr: OBJS.post, x: o.x * T + 5, y: o.y * T + 2, w: 6, h: 14, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 3, ry: 2, a: 0.20 } };
    case 'scarecrow': return { spr: OBJS.scarecrow, x: o.x * T, y: o.y * T - 14, w: 16, h: 30, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 6, ry: 2, a: 0.24 } };
    case 'hay': return { spr: OBJS.hay, x: o.x * T - 1, y: (o.y + 1) * T - 16, w: 18, h: 16, sort: (o.y + 1) * T, sh: { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 8, ry: 2, a: 0.22 } };
    case 'fountain': return { spr: OBJS.fountain, x: o.x * T, y: o.y * T, w: 48, h: 48, sort: (o.y + 3) * T, sh: { cx: o.x * T + 24, cy: o.y * T + 40, rx: 22, ry: 6, a: 0.24 } };
    case 'stall': return { spr: OBJS.stall, x: o.x * T - 6, y: (o.y + 2) * T - 40, w: 44, h: 40, sort: (o.y + 2) * T, sh: { cx: o.x * T + 16, cy: (o.y + 2) * T - 3, rx: 18, ry: 4, a: 0.24 } };
    default: return null;
  }
}

const OBSTACLE_ART = {
  weed: { spr: () => OBJS.weed, x: 0, y: 2, sort: 1 },
  branch: { spr: () => OBJS.branch, x: 0, y: 4, sort: 1 },
  stone: { spr: () => OBJS.rock, x: 0, y: 2, sort: 1 },
  tree: { spr: () => OBJS.tree, x: -15, y: -48, sort: 1 },
};

function drawObjects() {
  const drawList = [];
  if (isMap()) {
    for (const o of mapOf().objects) {
      const a = objAnchor(o);
      if (a) drawList.push({ ...a, kind: 'obj', o });
    }
  }
  if (G.scene === 'farm') {
    // 절임통 (회관 3단계 이후 산 만큼)
    for (const j of S?.life?.jars?.slots || []) {
      const at = CFG.jarSlots[j.slot];
      if (!at || !OBJS.jar) continue;
      drawList.push({
        spr: OBJS.jar, x: at.x * T, y: (at.y + 1) * T - 22, w: 16, h: 22, sort: (at.y + 1) * T,
        sh: { cx: at.x * T + 8, cy: (at.y + 1) * T - 1, rx: 6, ry: 2, a: 0.24 }, kind: 'jar', jar: j,
      });
    }
    for (const [k, kind] of OBS) {
      const [gx, gy] = k.split(',').map(Number);
      const art = OBSTACLE_ART[kind];
      if (!art) continue;
      drawList.push({
        spr: art.spr(), x: gx * T + (art.x || 0), y: gy * T + (art.y || 0),
        w: kind === 'tree' ? 46 : 16, h: kind === 'tree' ? 64 : 16,
        sort: (gy + 1) * T, kind: 'obs', gx, gy,
      });
    }
  }
  if (!isMap()) {
    drawList.push({ spr: OBJS.bed, x: 2 * T, y: 3 * T, w: 16, h: 32, sort: 5.5 * T, kind: 'bed' });
  }
  // 캐릭터도 같은 목록에 넣고 y로 정렬
  const p = G.player;
  drawList.push({ char: true, x: p.x - CHAR_W / 2, y: p.y - CHAR_H, sort: p.y, who: 'me' });
  for (const peer of G.peers.values()) {
    if (sceneOfPeer(peer) !== G.scene) continue;
    drawList.push({ char: true, x: peer.rx - CHAR_W / 2, y: peer.ry - CHAR_H, sort: peer.ry, who: 'peer', peer });
  }
  if (G.scene === 'village') {
    for (const n of G.npcs) drawList.push({ char: true, x: n.x - CHAR_W / 2, y: n.y - CHAR_H, sort: n.y, who: 'npc', npc: n });
  }
  drawList.sort((a, b) => a.sort - b.sort);
  // 접지 그림자 먼저 — 오브젝트가 땅에 붙어 보이게
  for (const d of drawList) {
    if (d.sh) groundShadow(d.sh.cx, d.sh.cy, d.sh.rx, d.sh.ry, d.sh.a);
    else if (d.kind === 'obs') {
      const gy = (d.sort || 0) - 1;
      groundShadow(d.x + (d.w || 16) / 2, gy, d.w > 20 ? 11 : 6, 3, 0.22);
    }
  }
  for (const d of drawList) {
    if (d.char) {
      if (d.who === 'me') drawMe(now);
      else if (d.who === 'peer') drawPeer(d.peer, now);
      else drawNpc(d.npc, now);
    } else if (d.kind === 'bed') {
      ctx.drawImage(d.spr, d.x, d.y);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(d.x + 6, d.y + 4, 4, 3);
    } else if (d.kind === 'jar') {
      ctx.drawImage(d.spr, Math.round(d.x), Math.round(d.y));
      if (d.jar.item) {
        // 익는 중이면 작은 거품, 다 익었으면 반짝임
        const tw = (Math.sin(now / 240 + d.jar.slot) + 1) / 2;
        ctx.fillStyle = d.jar.ready ? `rgba(255,236,150,${0.55 + tw * 0.45})` : `rgba(240,230,210,${0.35 + tw * 0.3})`;
        ctx.fillRect(Math.round(d.x) + 7, Math.round(d.y) - 3 - Math.round(tw * 2), 2, 2);
        if (d.jar.ready) ctx.fillRect(Math.round(d.x) + 11, Math.round(d.y) + 1, 1, 1);
      }
    } else if (d.kind === 'obs' && ((d.gx * 7 + d.gy * 13) & 1)) {
      // 장애물은 자리마다 좌우를 뒤집어 같은 그림이 반복돼 보이지 않게
      ctx.save();
      ctx.translate(Math.round(d.x) + d.spr.width, Math.round(d.y));
      ctx.scale(-1, 1);
      ctx.drawImage(d.spr, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(d.spr, Math.round(d.x), Math.round(d.y));
    }
  }
}

// ── v17 축제 장식 (회관 5단계 이후 마을 광장) ─────────────
const BUNTING = ['#d9534a', '#e8c24a', '#6aa84f', '#5f86b8', '#e58f9a', '#f2e7d6'];
function drawFestival(t) {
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

let now = 0;

function charFrame(anim, moving) {
  if (!moving) return 0;
  return Math.floor(anim) % 4;
}

const CHAR_W = ART.CHAR_W || 24, CHAR_H = ART.CHAR_H || 36;

// 픽셀 단위 계단 타원 그림자 — 부드럽게 퍼지되 도트가 살아 있습니다.
function groundShadow(cx, cy, rx, ry, a = 0.24) {
  if (a == null) a = 0.24;
  cx = Math.round(cx); cy = Math.round(cy);
  for (let dy = -ry; dy <= ry; dy++) {
    const fall = 1 - Math.abs(dy) / (ry + 1);
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((ry + 0.4) * (ry + 0.4)))));
    if (w < 1) continue;
    ctx.fillStyle = `rgba(48,33,22,${(a * fall).toFixed(3)})`;
    ctx.fillRect(cx - w, cy + dy, w * 2, 1);
  }
}

function drawShadow(x, y) {
  groundShadow(x, y + 1, 7, 3, 0.34);
}

function drawCharSprite(spr, x, y) {
  ctx.drawImage(spr, Math.round(x - CHAR_W / 2), Math.round(y - CHAR_H));
}

function drawMe(t) {
  const p = G.player;
  const set = CHARS[p.lookKey || 'boy'];
  const af = actionFrame();
  let spr, dip = 0;
  if (af != null && set.action) {
    spr = set.action[p.dir][af];
    const pr = swingProgress();
    dip = pr > 0.4 && pr < 0.82 ? 1 : 0;   // 내려치는 순간 1px 내려앉는 무게
  } else {
    spr = set[p.dir][charFrame(p.anim, p.moving)];
  }
  drawShadow(p.x, p.y);
  drawCharSprite(spr, p.x, p.y + dip);
  drawSwing(t);
}

function drawPeer(peer, t) {
  const set = CHARS[peer.character === 'girl' ? 'girl' : 'boy'];
  const f = charFrame(t / 120 + peer.x * 0.1, peer.moving);
  peer.rx = lerp(peer.rx, peer.x, 0.25);
  peer.ry = lerp(peer.ry, peer.y, 0.25);
  drawShadow(peer.rx, peer.ry);
  const swinging = peer.swing && t - (peer.swingAt || 0) < 480;
  if (swinging && set.action && set.action[peer.dir]) {
    const k = clamp((t - (peer.swingAt || 0)) / 440, 0, 1);
    drawCharSprite(set.action[peer.dir][k < 0.35 ? 0 : k < 0.7 ? 1 : 2], peer.rx, peer.ry);
    drawToolArc({
      tool: peer.tool || 'hoe', dir: peer.dir || 'down', prog: k,
      x: peer.rx, y: peer.ry, trail: false,
    });
  } else {
    drawCharSprite(set[peer.dir] ? set[peer.dir][f] : set.down[0], peer.rx, peer.ry);
  }
}

function drawNpc(n, t) {
  const set = CHARS[n.id] || CHARS.dal;
  const f = charFrame(n.anim, n.moving);
  drawShadow(n.x, n.y);
  drawCharSprite(set[n.dir][f], n.x, n.y);
}

// ── 스윙 진행도 ─────────────────────────────────────────
function swingProgress() {
  if (G.swingDur <= 0) return 1;
  return clamp(1 - G.swing / G.swingDur, 0, 1);
}
function actionFrame() {
  if (G.swing <= 0) return null;
  const p = swingProgress();
  return p < 0.34 ? 0 : p < 0.74 ? 1 : 2;
}
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// 타격 시점(hit)에 이미 목표 방향(0.86)에 닿도록 앞쪽에 힘을 싣는 곡선.
// 남은 구간은 14%만 더 따라 나가 '휙 내려치고 살짝 파고드는' 느낌을 냅니다.
function swingEase(p, hit = 0.52) {
  if (p <= hit) return 0.86 * (1 - Math.pow(1 - p / hit, 2.2));
  return 0.86 + 0.14 * ((p - hit) / Math.max(0.001, 1 - hit));
}

// 방향별 기준 각도(도) — 화면 좌표(오른쪽 0°, 아래 90°)
const FACE_ANGLE = { right: 0, down: 90, left: 180, up: -90 };

function swingShape(tool, kind) {
  // len: 손까지 거리 · extra: 종류별로 더 크게 따라 나가는 각도
  if (kind === 'chop') return { len: 24, extra: 0, size: 24 };
  if (kind === 'pour') return { len: 22, extra: 26, size: 22 };
  if (kind === 'sweep') return { len: 27, extra: 48, size: 24 };
  if (kind === 'toss') return { len: 19, extra: 8, size: 18 };
  return { len: 19, extra: 6, size: 18 };
}

// ── v16 · 도구 손잡이 자리 ───────────────────────────────
// 액션 시트(yujun/jieun-action)의 주먹 좌표에 손잡이를 붙입니다.
//   [dx, dy] = 발 기준 픽셀(셀 64×80 기준 x-32, y-80) · ang = 도구 날이 향하는 각도(도)
//   프레임0 준비(머리 위) → 프레임1 타격(몸 앞) → 프레임2 마무리(허리 아래)
const ACTION_HAND = {
  down: [[17, -48, -70], [4, -16, 76], [4, -11, 86]],
  up: [[15, -49, -70], [13, -20, 78], [13, -18, 88]],
  left: [[-4, -53, -52], [-13, -23, 172], [-6, -15, 162]],
};
const HAND_EASE = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function handPose(dir, prog) {
  const flip = dir === 'right';                    // 우측은 좌측의 정확한 거울상
  const list = ACTION_HAND[flip ? 'left' : (ACTION_HAND[dir] ? dir : 'down')];
  const p = clamp(prog, 0, 1);
  const seg = p < 0.5 ? 0 : 1;
  const a = list[seg], b = list[seg + 1];
  const t = HAND_EASE(clamp((p - seg * 0.5) / 0.5, 0, 1));
  const dx = a[0] + (b[0] - a[0]) * t;
  const dy = a[1] + (b[1] - a[1]) * t;
  const ang = a[2] + (b[2] - a[2]) * t;
  return flip ? { dx: -dx, dy, ang: 180 - ang } : { dx, dy, ang };
}

function drawToolArc({ tool, dir, prog, x, y, trail = true }) {
  const shape = swingShape(tool, swingOf(tool).kind);
  const icon = ICONS[tool] || ICONS.hoe;
  const pose = handPose(dir, prog);
  const ang = pose.ang * Math.PI / 180;
  const hx = x + pose.dx;
  const hy = y + pose.dy;
  const sz = shape.size || 20;

  // 궤적(swoosh) — 방금 지나온 손잡이·날 자리를 옅게 남깁니다.
  if (trail && prog > 0.08 && prog < 0.97) {
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const back = handPose(dir, clamp(prog - (i + 1) * 0.033, 0, 1));
      const aa = back.ang * Math.PI / 180;
      const al = (1 - i / steps) * 0.3;
      ctx.fillStyle = `rgba(255,250,225,${al.toFixed(3)})`;
      const sx = x + back.dx + Math.cos(aa) * sz * 0.55;
      const sy = y + back.dy + Math.sin(aa) * sz * 0.55;
      const mx = x + back.dx + Math.cos(aa) * (sz * 0.95);
      const my = y + back.dy + Math.sin(aa) * (sz * 0.95);
      ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 3);
      ctx.fillRect(Math.round(mx) - 1, Math.round(my) - 1, 2, 2);
    }
  }

  // 손 — 주먹 위에 손잡이 끝이 오도록 살색 손을 얹습니다.
  ctx.fillStyle = 'rgba(60,40,25,0.5)';
  ctx.fillRect(Math.round(hx) - 2, Math.round(hy) + 1, 4, 1);
  ctx.fillStyle = '#f2c49a';
  ctx.fillRect(Math.round(hx) - 1, Math.round(hy) - 1, 3, 3);

  // 아이콘은 손잡이 끝(왼쪽 아래 모서리)이 주먹에 오게 놓고, 손잡이가 ang 쪽을 향하게 돌립니다.
  // (아이콘 기본 손잡이 방향 = 오른쪽 위 45°)
  ctx.save();
  ctx.translate(Math.round(hx), Math.round(hy));
  ctx.rotate(ang + Math.PI / 4);
  ctx.drawImage(icon, -sz * 0.06, -sz * 0.94, sz, sz);
  ctx.restore();
  return { hx, hy, ang };
}

function drawSwing() {
  if (G.swing <= 0) return;
  const prog = swingProgress();
  const p = G.player;
  drawToolArc({ tool: G.swingTool || G.tool, dir: G.swingDir || p.dir, prog, x: p.x, y: p.y });
}

// ── 파편 · 물방울 ────────────────────────────────────────
const FX_COLORS = {
  dirt: ['#7a5230', '#96683f', '#5d3d24', '#a8784a'],
  wood: ['#b9854a', '#8a5f37', '#d8ab6a'],
  stone: ['#b9b6ad', '#8f8d86', '#d8d5cb'],
  water: ['#8fd6f5', '#5fb4e0', '#c9ecfb'],
  leaf: ['#6aa84f', '#8fbf6a', '#4d7f38'],
  harvest: ['#ffd76a', '#f0a53a', '#fff3c0'],
  seed: ['#e8d08a', '#c9b06a'],
};

function spawnBurst(x, y, kind, n = 7, spread = 2.4) {
  const colors = FX_COLORS[kind] || FX_COLORS.dirt;
  for (let i = 0; i < n; i++) {
    if (G.fx.length > 90) break;
    G.fx.push({
      x: x + (Math.random() - 0.5) * spread * 6,
      y: y + (Math.random() - 0.5) * 3,
      vx: (Math.random() - 0.5) * 34,
      vy: -Math.random() * 26 - 4,
      g: kind === 'water' ? 120 : 90,
      t: 0,
      life: 0.34 + Math.random() * 0.42,
      c: colors[(Math.random() * colors.length) | 0],
      s: Math.random() < 0.35 ? 2 : 1,
    });
  }
}

/** 바라보는 칸(들)에 도구별 파편을 뿌립니다. */
function impactFx(tiles, kind) {
  for (const t of tiles || []) {
    const cx = t.gx * T + 8, cy = t.gy * T + 11;
    if (kind === 'water') {
      spawnBurst(cx, cy - 6, 'water', 6, 2.6);
      spawnBurst(cx, cy, 'water', 3, 1.4);
    } else if (kind === 'harvest') {
      spawnBurst(cx, cy - 4, 'harvest', 7, 1.8);
    } else if (kind === 'seed') {
      spawnBurst(cx, cy - 2, 'seed', 4, 1.2);
    } else {
      spawnBurst(cx, cy, kind, 5, 2.2);
    }
  }
}

function updateFx(dt) {
  for (const p of G.fx) {
    p.t += dt;
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  G.fx = G.fx.filter((p) => p.t < p.life);
}

function drawFx() {
  for (const p of G.fx) {
    const a = clamp(1 - p.t / p.life, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.c;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  ctx.globalAlpha = 1;
}

function drawTarget() {
  if (G.hideTarget) return;
  if (modalOpen() || G.sleeping || FISHING.phase) return;
  if (G.scene !== 'farm' && !(G.scene === 'village' && G.tool === 'rod')) return;
  const tg = targetTile();
  const useArea = G.scene === 'farm' && (G.tool === 'hoe' || G.tool === 'water');
  const shape = useArea ? areaShape(G.tool) : 'single';
  const tiles = areaTiles(shape, tg.gx, tg.gy, G.player.dir);
  const action = targetActionInfo();
  const multi = tiles.length > 1;
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const t of tiles) {
    const ok = tileReady(t, G.tool);
    const x = t.gx * T, y = t.gy * T;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + T); maxY = Math.max(maxY, y + T);
    ctx.fillStyle = ok ? 'rgba(255,240,170,0.20)' : multi ? 'rgba(120,140,120,0.14)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, T, T);
    ctx.strokeStyle = ok ? 'rgba(255,228,120,0.9)' : 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    if (!multi) {
      ctx.fillStyle = ok ? '#ffe478' : 'rgba(255,255,255,0.85)';
      ctx.fillRect(x, y, 3, 1); ctx.fillRect(x, y, 1, 3);
      ctx.fillRect(x + T - 3, y, 3, 1); ctx.fillRect(x + T - 1, y, 1, 3);
      ctx.fillRect(x, y + T - 1, 3, 1); ctx.fillRect(x, y + T - 3, 1, 3);
      ctx.fillRect(x + T - 3, y + T - 1, 3, 1); ctx.fillRect(x + T - 1, y + T - 3, 1, 3);
    }
  }
  // 3칸·5칸·9칸은 전체를 한 덩어리로 보이게 바깥 테두리를 한 번 더
  if (multi) {
    ctx.strokeStyle = action ? 'rgba(255,232,140,0.95)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(minX + 1, minY + 1, maxX - minX - 2, maxY - minY - 2);
  }
}

// ── 도구 범위 ──────────────────────────────────────────
function toolLevel(tool) {
  const t = S?.me?.tools || {};
  return Number(t[tool] || 0);
}
function areaShape(tool) {
  const list = CFG.toolLevels && CFG.toolLevels[tool];
  if (!list) return 'single';
  const lv = toolLevel(tool);
  return (list[Math.min(lv, list.length - 1)] || list[0]).shape;
}
/** 서버(src/world.js)의 toolTiles 와 같은 규칙입니다. */
function areaTiles(shape, fx, fy, dir) {
  const front = { gx: fx, gy: fy };
  if (shape === 'single' || !shape) return [front];
  const vertical = dir === 'up' || dir === 'down';
  if (shape === 'line3' || shape === 'line5') {
    const r = shape === 'line3' ? 1 : 2;
    const out = [];
    for (let d = -r; d <= r; d++) out.push(vertical ? { gx: fx + d, gy: fy } : { gx: fx, gy: fy + d });
    return out;
  }
  if (shape === 'square9') {
    const fwd = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const out = [];
    for (let depth = 0; depth < 3; depth++) {
      for (const side of [-1, 0, 1]) {
        out.push(vertical ? { gx: fx + side, gy: fy + fwd * depth } : { gx: fx + fwd * depth, gy: fy + side });
      }
    }
    return out;
  }
  return [front];
}
/** 이 칸에 지금 도구를 쓸 수 있는가(하이라이트 밝기용) */
function tileReady(t, tool) {
  if (tool === 'rod') return G.scene === 'village' && !!waterAhead();
  if (G.scene !== 'farm') return false;
  if (!inFarmTile(t.gx, t.gy)) return false;
  if (solidAt(t.gx, t.gy)) return false;
  const k = key(t.gx, t.gy);
  if (OBS.has(k)) return false;
  const plot = PLOT_MAP.get(k);
  if (tool === 'hoe') return !plot;
  if (tool === 'water') return !!plot && !!plot.item && !plot.watered;
  return false;
}

function drawDust() {
  for (const d of G.dust) {
    ctx.fillStyle = `rgba(230,220,190,${0.5 * (1 - d.t / d.life)})`;
    ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 2);
  }
}

function drawAmbient(minute) {
  const m = minute % 1440;
  let color = null, a = 0;
  if (m >= 360 && m < 450) { color = '#ff9a4a'; a = (450 - m) / 90 * 0.18; }
  else if (m >= 1020 && m < 1140) { color = '#ff8a3a'; a = (m - 1020) / 120 * 0.16; }
  else if (m >= 1140 && m < 1260) { color = '#2a3a8a'; a = (m - 1140) / 120 * 0.3; }
  else if (m >= 1260 || m < 360) { color = '#141e4a'; a = 0.42; }
  if (!color) return;
  ctx.fillStyle = color;
  ctx.globalAlpha = a;
  ctx.fillRect(0, 0, canvas.width, canvas.height);   // DPR 배율까지 덮도록 캔버스 크기 기준
  ctx.globalAlpha = 1;
}

function render(t) {
  now = t;
  const minute = clockMinute();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const camX = Math.round(G.cam.x), camY = Math.round(G.cam.y);
  ctx.setTransform(zoom * DPR, 0, 0, zoom * DPR, -camX * zoom * DPR, -camY * zoom * DPR);
  drawGround(t);
  drawTarget();
  drawObjects();
  drawFestival(t);
  drawBobber(t);
  drawFx();
  drawDust();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawAmbient(minute);
  drawFishingUI(t);
}

// ── 상호작용 ────────────────────────────────────────────
function modalOpen() { return !$('#modal').hidden || !$('#morning').hidden || !!(endingEl && !endingEl.hidden); }

function nearPoint(px, py, r = 26) {
  return Math.hypot(G.player.x - px, G.player.y - py) < r;
}

function npcNear() {
  if (G.scene !== 'village') return null;
  let best = null, bd = 34;
  for (const n of G.npcs) {
    const d = Math.hypot(G.player.x - n.x, G.player.y - n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

function houseDoorNear() {
  if (G.scene === 'farm') {
    for (const h of CFG.houses) {
      const px = h.doorX * T + 8, py = (h.y + h.h) * T + 6;
      if (nearPoint(px, py, 24)) return { type: 'house', slot: h.slot };
    }
  } else if (G.scene === 'village') {
    const sp = CFG.shop;
    if (nearPoint(sp.doorX * T + 8, (sp.y + sp.h) * T + 6, 26)) return { type: 'shop' };
    const hl = CFG.hall;
    if (nearPoint(hl.doorX * T + 8, (hl.y + hl.h) * T + 6, 26)) return { type: 'hall' };
  }
  return null;
}

function binNear() {
  if (G.scene !== 'farm') return false;
  return nearPoint(CFG.bin.x * T + 8, (CFG.bin.y + 1) * T, 26);
}

function boardNear() {
  if (G.scene !== 'village') return false;
  const b = CFG.board;
  return nearPoint((b.x + (b.w || 2) / 2) * T, (b.y + 1) * T + 10, 28);
}

/** 바라보는 앞 칸(또는 그 앞 칸)이 절임통이면 칸 번호 */
function jarAhead() {
  if (G.scene !== 'farm') return -1;
  const tg = targetTile();
  return jarSlotAt(tg.gx, tg.gy);
}

/** 바라보는 쪽 1~3칸 안의 물 칸 (낚시 찌가 떨어질 자리) */
function waterAhead() {
  if (G.scene !== 'village') return null;
  const f = tileOfFeet();
  const d = G.player.dir;
  const dx = d === 'left' ? -1 : d === 'right' ? 1 : 0, dy = d === 'up' ? -1 : d === 'down' ? 1 : 0;
  const g = sceneGround();
  for (let i = 1; i <= 3; i++) {
    const gx = f.gx + dx * i, gy = f.gy + dy * i;
    const c = g[gy] && g[gy][gx];
    if (c === '~') return { gx: gx + dx, gy: gy + dy, near: { gx, gy } };
    if (c !== 's' && c !== 'B' && c !== ':' && i === 1 && c !== '.' && c !== ',' && c !== ';') return null;
  }
  return null;
}

function targetActionInfo() {
  if (G.scene !== 'farm') return null;
  const tg = targetTile();
  const k = key(tg.gx, tg.gy);
  if (OBS.has(k)) return { kind: 'obstacle', type: OBS.get(k), gx: tg.gx, gy: tg.gy };
  const plot = PLOT_MAP.get(k);
  if (plot) {
    if (plot.ready) return { kind: 'harvest', plot };
    if (plot.item) return { kind: 'water', plot };
    return { kind: 'plant', plot };
  }
  if (G.tool === 'hoe' && inFarmTile(tg.gx, tg.gy) && !solidAt(tg.gx, tg.gy)) return { kind: 'till', gx: tg.gx, gy: tg.gy };
  return null;
}

function inFarmTile(gx, gy) {
  const f = CFG.farm;
  return gx >= f.x1 && gx <= f.x2 && gy >= f.y1 && gy <= f.y2;
}

function setTool(tool) {
  G.tool = tool;
  if (localStorage.getItem('cozy-v6-tool') !== tool) localStorage.setItem('cozy-v6-tool', tool);
  renderHUD();
}

function currentSeedList() {
  const out = [];
  for (const [id, meta] of Object.entries(CFG.items)) {
    if (meta.seed && (S?.inventory?.[id] || 0) > 0) out.push(id);
  }
  return out;
}

function startSwing(tool) {
  const spec = swingOf(tool);
  G.swingDur = spec.dur;
  G.swing = spec.dur;
  G.swingTool = tool;
  G.swingDir = G.player.dir;
  sfx('swing');
}

/** 스윙이 타격 지점에 닿는 순간에 실제 동작을 보냅니다(모션과 결과가 따로 놀지 않게). */
function swingThen(tool, fn) {
  if (G.pending) { const old = G.pending; G.pending = null; try { old.fn(); } catch { /* noop */ } }
  startSwing(tool);
  const spec = swingOf(tool);
  G.pending = { at: performance.now() + spec.dur * spec.hit * 1000, fn };
}

function frontTiles() {
  const tg = targetTile();
  const shape = (G.tool === 'hoe' || G.tool === 'water') ? areaShape(G.tool) : 'single';
  return areaTiles(shape, tg.gx, tg.gy, G.player.dir);
}

async function useTool() {
  if (!S || G.sleeping || modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  // 스윙 초반에는 입력을 삼켜 모션이 뚝 끊기지 않게 합니다.
  if (G.swing > 0 && swingProgress() < 0.38) return;
  const tool = G.tool;
  const tg = targetTile();
  const k = key(tg.gx, tg.gy);

  if (tool === 'rod') {
    if (G.scene !== 'village') { toast('낚시는 마을 강가에서 해요'); sfx('error'); return; }
    const w = waterAhead();
    if (!w) { toast('강을 바라보고 서서 낚싯대를 던져요'); sfx('error'); return; }
    startFishing(w);
    return;
  }

  // 1) 장애물 — 도구가 맞아야 합니다
  if (G.scene === 'farm' && OBS.has(k)) {
    const kind = OBS.get(k);
    const need = { weed: 'scythe', branch: 'scythe', stone: 'pickaxe', tree: 'axe' }[kind];
    if (need && tool !== need) {
      const name = { scythe: '낫', pickaxe: '곡괭이', axe: '도끼' }[need];
      sfx('error');
      toast(`이건 ${name}이 필요해요`);
      return;
    }
    swingThen(tool, async () => {
      if (kind === 'tree') sfx('chop');
      else if (kind === 'stone') sfx('pick');
      else sfx('scythe');
      const res = await action('clear', { gx: tg.gx, gy: tg.gy });
      if (res?.cleared) {
        impactFx([tg], kind === 'tree' ? 'wood' : kind === 'stone' ? 'stone' : 'leaf');
        toast(`${itemName(res.cleared.item)} ${res.cleared.qty}개를 얻었어요`);
        if (res.cleared.kind === 'tree') sfx('chop');
      }
    });
    return;
  }

  // 2) 밭
  if (G.scene === 'farm') {
    const plot = PLOT_MAP.get(k);
    if (plot) {
      if (plot.ready) {
        if (tool !== 'hand') { toast('수확은 손으로 해요 (7번)'); sfx('error'); return; }
        swingThen(tool, async () => {
          sfx('harvest');
          const res = await action('harvest', { gx: tg.gx, gy: tg.gy });
          if (res?.harvested) {
            impactFx([tg], 'harvest');
            const bonus = res.harvested.bonus ? ' (보너스 +1!)' : '';
            toast(`${res.harvested.name}을(를) 수확했어요!${bonus}`);
          }
        });
        return;
      }
      if (plot.item) {
        if (tool !== 'water') { toast('물뿌리개로 물을 줄 수 있어요 (2번)'); return; }
        if (plot.watered) { toast('오늘은 이미 물을 줬어요'); return; }
        const tiles = frontTiles();
        swingThen(tool, async () => {
          sfx('splash');
          const res = await action('water', { gx: tg.gx, gy: tg.gy, dir: G.player.dir });
          if (res?.applied) {
            impactFx(res.tiles || [tg], 'water');
            if (res.applied > 1) toast(`${res.applied}칸에 물을 줬어요`);
          }
        });
        return;
      }
      if (tool === 'seeds') {
        const seeds = currentSeedList();
        if (!seeds.length) { toast('가방에 씨앗이 없어요. 잡화점에서 사요'); sfx('error'); return; }
        if (seeds.length === 1 || G.seed === seeds[0] || (G.seed && S.inventory[G.seed])) {
          if (G.seed && S.inventory[G.seed]) { plant(G.seed, tg.gx, tg.gy); return; }
        }
        openSeedPicker((seed) => plant(seed, tg.gx, tg.gy));
        return;
      }
      if (tool === 'hoe') { toast('이미 갈아 둔 밭이에요'); return; }
      toast('씨앗을 심으려면 씨앗을 골라요 (6번)');
      return;
    }
    if (tool === 'hoe' && inFarmTile(tg.gx, tg.gy) && !solidAt(tg.gx, tg.gy)) {
      swingThen(tool, async () => {
        sfx('hoe');
        const res = await action('till', { gx: tg.gx, gy: tg.gy, dir: G.player.dir });
        if (res?.applied) {
          impactFx(res.tiles || [tg], 'dirt');
          if (res.applied > 1) toast(`${res.applied}칸을 갈았어요`);
        }
      });
      return;
    }
    if (tool === 'water') {
      // 갈아만 두고 아무것도 안 심은 칸 등 — 물뿌리개를 헛휘두름
      swingThen(tool, () => { sfx('water'); impactFx([tg], 'water'); });
      return;
    }
  }
  swingThen(tool, () => sfx('swing'));
}

async function plant(seed, gx, gy) {
  startSwing('seeds');
  const res = await action('plant', { gx, gy, seed });
  if (res?.ok) {
    impactFx([{ gx, gy }], 'seed');
    const nm = (CFG.items[seed] || {}).name || '씨앗';
    toast(`${nm}을(를) 심었어요`);
    if ((S.inventory?.[seed] || 0) <= 0) {
      const rest = currentSeedList();
      if (rest.length) G.seed = rest[0];
    }
  }
}

async function action(type, payload = {}) {
  if (!S) return null;
  try {
    const res = await api('/api/action', { body: { type, payload } });
    if (res.state) applyState(res.state);
    if (!res.ok) {
      if (res.message) { toast(res.message); sfx('error'); }
      return null;
    }
    // 친구 화면도 곧바로 새로고침되게 (밭·회관·의뢰는 둘이 같이 봅니다)
    if (ws && ws.readyState === 1 && !['talk', 'fishCast'].includes(type)) {
      try { ws.send(JSON.stringify({ t: 'state' })); } catch { /* noop */ }
    }
    return res;
  } catch {
    toast('연결이 잠시 끊겼어요');
    return null;
  }
}

function interact() {
  if (!S || G.sleeping || modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  // 집안
  if (!isMap()) {
    if (nearPoint(2.6 * T, 4 * T, 30)) { trySleep(); return; }
    if (nearPoint(6.5 * T, 8 * T, 30) || (tileOfFeet().gx === 6 && tileOfFeet().gy === 7)) {
      leaveHouse(Number(G.scene.split(':')[1]) || 0);
      return;
    }
    toast('문 쪽으로 걸어 나가면 밖으로 나가요');
    return;
  }
  const n = npcNear();
  if (n) { talkTo(n); return; }
  const door = houseDoorNear();
  if (door?.type === 'house') { enterHouse(door.slot); return; }
  if (door?.type === 'shop') { openShop(); return; }
  if (door?.type === 'hall') { openHall(); return; }
  if (boardNear()) { openBoard(); return; }
  if (binNear()) { openBin(); return; }
  const jar = jarAhead();
  if (jar >= 0) { openJar(jar); return; }
  // 문 앞이 아니면 도구
  useTool();
}

function anyAction() {
  if (modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  const door = houseDoorNear();
  const n = npcNear();
  if (!isMap() || door || binNear() || boardNear() || jarAhead() >= 0 || n) { interact(); return; }
  useTool();
}

function heartsText(h, max = 5) { return '♥'.repeat(h) + '♡'.repeat(Math.max(0, max - h)); }

function talkTo(n) {
  const minute = clockMinute();
  const m = minute % 1440;
  const band = m < 660 ? 'morning' : m < 1080 ? 'day' : m < 1320 ? 'evening' : 'night';
  const fr = S?.life?.friends?.[n.id] || { hearts: 0, talked: false };
  const life = CFG.villagerLife[n.id];
  // 시간대 대사 + 하트 단계 대사를 번갈아
  const pool = [...(n.lines[band] || n.lines.day), ...((life && life.heartLines[fr.hearts]) || [])];
  n.talkN = (n.talkN || 0) + 1;
  const idx = Math.floor((CLK.day * 7 + n.talkN) % pool.length);
  const text = fr.talked ? pool[idx] : ((life && life.heartLines[fr.hearts][0]) || pool[idx]);
  n.bubble = text;
  n.bubbleAt = performance.now() + 4200;
  showDialogue(n.name, n.role, text, n.id);
  sfx('ui');
  if (!fr.talked) {
    action('talk', { npc: n.id }).then((res) => { if (res?.heart) onHeart(res.heart); });
  }
}

function onHeart(h) {
  if (!h) return;
  if (h.heartUp) {
    const nm = CFG.villagers[h.villager]?.name || '';
    showLevelUp(`${nm}와(과) 하트 ${h.hearts}개!`, heartsText(h.hearts), 'heart');
  }
  for (const rw of h.rewards || []) setTimeout(() => toast(rw.text, 4200), h.heartUp ? 2600 : 0);
  if ($('#dialogue').dataset.npc === h.villager) $('#dlg-hearts').textContent = heartsText(h.hearts);
}

function showDialogue(name, role, text, npcId = '') {
  $('#dlg-name').textContent = name;
  $('#dlg-role').textContent = role;
  $('#dlg-text').textContent = text;
  const fr = npcId ? S?.life?.friends?.[npcId] : null;
  $('#dlg-hearts').textContent = fr ? heartsText(fr.hearts) : '';
  $('#dlg-gift').hidden = !npcId;
  $('#dlg-gift').disabled = !!fr?.gifted;
  $('#dlg-gift').textContent = fr?.gifted ? '오늘 선물 완료' : '선물하기';
  $('#dialogue').dataset.npc = npcId;
  $('#dialogue').hidden = false;
  clearTimeout(showDialogue.t);
  showDialogue.t = setTimeout(() => { $('#dialogue').hidden = true; }, npcId ? 9000 : 6000);
}

// ── v17 낚시 ─────────────────────────────────────────────
// 버튼 하나(A / Space / 화면 꾹)로 끝까지: 던지기 → 입질 "!" 에 누르기 → 누르고 있으면 막대가 올라가는 릴 게이지.
// 어떤 물고기인지는 서버가 정하고, 다 끌어올린 뒤에야 알려 줍니다.
const FISHING = { phase: null };
const REEL_H = 200;

function practiceLeft() {
  const n = Number(localStorage.getItem('cozy-v17-fish-practice') || '0');
  return Math.max(0, 3 - n);
}

async function startFishing(w) {
  if (FISHING.phase) return;
  const g = sceneGround();
  const dx = Math.sign(w.near.gx - tileOfFeet().gx), dy = Math.sign(w.near.gy - tileOfFeet().gy);
  const nx = w.near.gx + dx, ny = w.near.gy + dy;
  const spot = g[ny] && g[ny][nx] === '~' ? { gx: nx, gy: ny } : w.near;
  FISHING.phase = 'cast';
  FISHING.spot = spot;
  FISHING.castAt = performance.now();
  startSwing('rod');
  sfx('swing');
  const res = await action('fishCast', {});
  if (!res?.cast) { FISHING.phase = null; return; }
  FISHING.cast = res.cast;
  FISHING.phase = 'wait';
  FISHING.biteAt = performance.now() + 1500 + Math.random() * 2600;
  setTimeout(() => sfx('splash'), 120);
}

function fishingPress() {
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

function beginReel() {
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

function updateFishing(dt) {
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
  if (wasReel && f.practice) {
    localStorage.setItem('cozy-v17-fish-practice', String(Number(localStorage.getItem('cozy-v17-fish-practice') || '0') + 1));
  }
  if (!success) {
    if (msg) toast(msg);
    sfx('error');
    action('fishReel', { success: false });
    return;
  }
  const res = await action('fishReel', { success: true });
  if (res?.fish?.caught) {
    const fi = res.fish;
    sfx('harvest');
    impactFx([f.spot], 'water');
    showLevelUp(`${fi.name}${fi.isNew ? ' · NEW!' : ''}`, `${(CFG.fishTiers[fi.tier] || {}).label || ''} · ${fi.price} G — ${fi.desc}`, 'fish');
    if (fi.treasure) setTimeout(() => { toast(`물속 보물상자에서 ${fi.treasure}동화를 찾았어요!`); sfx('coin'); }, 1200);
  }
}

function drawBobber(t) {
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
    const p2 = G.player;
    ctx.fillStyle = '#ffe478';
    ctx.fillRect(Math.round(p2.x) - 1, Math.round(p2.y) - 92, 3, 8);
    ctx.fillRect(Math.round(p2.x) - 1, Math.round(p2.y) - 82, 3, 3);
  }
}

/** 화면 오른쪽 릴 게이지 (화면 좌표) */
function drawFishingUI() {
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
    const icon = ICONS.fish1;
    if (icon) ctx.drawImage(icon, x + W / 2 - 11, fy - 11, 22, 22);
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

// ── 집 ──────────────────────────────────────────────────
function enterHouse(slot) {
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

function leaveHouse(slot) {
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

async function trySleep() {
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

let dreamEl = null;
function setDream(text) {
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
function setDreamText(t) {
  if (!dreamEl) setDream(t);
  else dreamEl.querySelector('p').textContent = t;
}
function hideDream() {
  G.dream = false;
  if (dreamEl) dreamEl.hidden = true;
}

function onNewDay(day, reason) {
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

let shownMorning = 0;

function morningSummary(rep) {
  if (!rep || !rep.items.length) return '어제는 상자에 넣어 둔 게 없었어요. 오늘 첫 수확을 노려 봐요.';
  const list = [...rep.items].sort((a, b) => b.qty - a.qty);
  const top = list[0];
  const others = list.length - 1;
  const nm = itemName(top.item);
  const rest = others > 0 ? ` 외 ${others}가지` : '';
  return `${nm} ${top.qty}개${rest}를 출하해 ${(rep.total || 0).toLocaleString()}동화를 받았어요.`;
}

function showMorning(day, from) {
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
    <div class="m-foot"><span>기력이 가득 찼어요</span><span class="m-chip">🌱 농사 Lv.${farmLv}</span></div>`;
  $('#morning').hidden = false;
  paintModalIcons();
  countUp($('#m-count'), total);
  if (total > 0) sfx('harvest');
}

function countUp(el, total, ms = 780) {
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

// ── 모달: 상점 · 가방 · 출하 ─────────────────────────────
function openModal(html) {
  $('#modal-body').innerHTML = html;
  $('#modal').hidden = false;
}
function closeModal() { $('#modal').hidden = true; }
function icon(img, cls = '') { return `<canvas class="ic ${cls}" width="32" height="32" data-icon="${img}"></canvas>`; }
function paintModalIcons() {
  for (const c of document.querySelectorAll('#modal-body canvas.ic, #morning-body canvas.ic, #hotbar canvas, .char-prev')) {
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const id = c.dataset.icon;
    if (id && ICONS[id]) {
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(ICONS[id], 0, 0, c.width, c.height);
    }
  }
}

function itemName(id) { return (CFG.items[id] || {}).name || id; }

let shopTab = 'goods';
function openShop(tab) {
  if (tab) shopTab = tab;
  sfx('ui');
  const tabs = `<div class="shop-tabs">
      <button data-shop-tab="goods" class="${shopTab === 'goods' ? 'on' : ''}">🌱 씨앗·간식</button>
      <button data-shop-tab="tools" class="${shopTab === 'tools' ? 'on' : ''}">🔨 도구 강화</button>
    </div>`;
  const body = shopTab === 'tools' ? toolShopHTML() : goodsShopHTML();
  openModal(`<h2>달이의 잡화점</h2>
    <p>가진 동화: <b>${S.me.coins} G</b></p>
    ${tabs}
    ${body}
    <button class="close" data-close>나가기</button>`);
  paintModalIcons();
}

function goodsShopHTML() {
  return CFG.shopStock.map((id) => {
    const meta = CFG.items[id];
    const have = S.inventory[id] || 0;
    const can = S.me.coins >= meta.price;
    return `<div class="row">${icon(id)}
      <div class="nm">${meta.name}<small>가지고 있음 ${have}개</small></div>
      <div class="price">${meta.price} G</div>
      <button data-buy="${id}" data-qty="1" ${can ? '' : 'disabled'}>1개</button>
      <button data-buy="${id}" data-qty="5" class="ghost" ${can ? '' : 'disabled'}>5개</button></div>`;
  }).join('');
}

function toolCostNow(tool) {
  const lv = toolLevel(tool);
  return (S?.me?.staminaCost || {})[tool] ?? (CFG.toolLevels[tool][lv] || {}).stamina ?? 1;
}

function toolShopHTML() {
  const rows = ['hoe', 'water'].map((tool) => {
    const lv = toolLevel(tool);
    const list = CFG.toolLevels[tool];
    const cur = list[lv];
    const next = list[lv + 1];
    const grade = (CFG.toolGrades || [])[lv] || { name: '기본', color: '#9a8f80' };
    const iconId = tool === 'water' ? 'water' : 'hoe';
    const head = `<div class="nm">${CFG.toolNames[tool]} <b style="color:${grade.color}">${grade.name}</b>` +
      (next ? ` → <b style="color:${(CFG.toolGrades[lv + 1] || {}).color}">${(CFG.toolGrades[lv + 1] || {}).name}</b>` : '') +
      `<small>지금 ${cur.label} · 기력 ${toolCostNow(tool)}</small>` +
      (next ? `<small>강화하면 ${next.label} · 기력 ${next.stamina}</small>` : '<small>최고 등급이에요</small>') +
      `</div>`;
    if (!next) {
      return `<div class="row tool-row">${icon(iconId)}${head}<div class="price">MAX</div></div>`;
    }
    const can = S.me.coins >= next.coins;
    return `<div class="row tool-row">${icon(iconId)}${head}
      <div class="price">${next.coins.toLocaleString()} G</div>
      <button data-upgrade="${tool}" ${can ? '' : 'disabled'}>강화</button></div>`;
  }).join('');

  const jars = S.life?.jars || { unlocked: false, count: 0, max: 4, nextPrice: 800 };
  const jarRow = `<div class="row tool-row">${icon('pickle-turnip')}<div class="nm">절임통 <b>${jars.count}/${jars.max}</b>
      <small>${jars.unlocked ? '작물 하나 → 다음 날 아침 ×3 값 절임 · 농장 출하 상자 옆에 놓여요' : '회관 3단계(공동 주방)를 고치면 살 수 있어요'}</small></div>
      ${jars.nextPrice == null ? '<div class="price">MAX</div>' : `<div class="price">${jars.nextPrice.toLocaleString()} G</div>
      <button data-buy-jar ${jars.unlocked && S.me.coins >= jars.nextPrice ? '' : 'disabled'}>사기</button>`}</div>`;
  const f = S.me.farming || { level: 0, xp: 0, pct: 0, need: 0, next: null };
  const rewards = (CFG.farming.rewards || []).map((r) =>
    `<li class="${r.level <= f.level ? 'got' : ''}">Lv.${r.level} — ${r.text}</li>`).join('');
  return `<div class="tool-list">${rows}${jarRow}</div>
    <h3>🌱 농사 스킬</h3>
    <div class="skill-box">
      <div class="skill-head"><b>Lv.${f.level}</b><span>${f.next == null ? '최고 레벨' : `다음까지 ${f.need} XP`}</span></div>
      <div class="skill-bar"><i style="width:${f.pct}%"></i></div>
      <ul class="skill-rewards">${rewards}</ul>
    </div>`;
}

function openBin() {
  sfx('ui');
  const sellable = Object.entries(S.inventory).filter(([id, qty]) => qty > 0 && CFG.items[id] && !CFG.items[id].seed);
  const rows = sellable.map(([id, qty]) => `<div class="row">${icon(id)}
    <div class="nm">${itemName(id)} ×${qty}<small>개당 ${CFG.items[id].price} G</small></div>
    <div class="price">${CFG.items[id].price * qty} G</div>
    <button data-ship="${id}" data-qty="1">1개</button>
    <button data-ship="${id}" data-qty="${qty}" class="ghost">전부</button></div>`).join('');
  const pending = (S.shipments || []).map((s) => `${itemName(s.item)} ×${s.qty}`).join(', ');
  openModal(`<h2>출하 상자</h2>
    <p>넣어 둔 물건은 <b>내일 아침 6시</b>에 정산돼요. 오늘 넣은 것: ${pending || '없음'} (${S.shipmentTotal || 0} G)</p>
    ${rows || '<div class="empty">출하할 수 있는 물건이 없어요. 농장에서 작물을 거두거나 나무를 베어 보세요.</div>'}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

function openBag() {
  sfx('ui');
  const items = Object.entries(S.inventory).filter(([, q]) => q > 0);
  const rows = items.map(([id, qty]) => {
    const meta = CFG.items[id] || { name: id, price: 0 };
    const eat = meta.stamina ? `<button data-eat="${id}">먹기 +${meta.stamina}</button>` : '';
    return `<div class="row">${icon(id)}<div class="nm">${itemName(id)} ×${qty}
      <small>${meta.stamina ? '기력 회복' : '출하 ' + meta.price + ' G'}</small></div>${eat}</div>`;
  }).join('');
  const f = S.me.farming || { level: 0, pct: 0, need: 0, next: null };
  const grades = ['hoe', 'water'].map((tool) => {
    const lv = toolLevel(tool);
    const g = (CFG.toolGrades || [])[lv] || { name: '기본', color: '#9a8f80' };
    return `<span class="grade-pill" style="--gc:${g.color}">${CFG.toolNames[tool]} <b>${g.name}</b> · 기력 ${toolCostNow(tool)}</span>`;
  }).join('');
  const tabs = `<div class="shop-tabs">
      <button data-bag-tab="items" class="${bagTab === 'items' ? 'on' : ''}">🎒 가방</button>
      <button data-bag-tab="dex" class="${bagTab === 'dex' ? 'on' : ''}">📖 도감</button>
      <button data-bag-tab="town" class="${bagTab === 'town' ? 'on' : ''}">🏡 마을</button>
    </div>`;
  const inner = bagTab === 'dex' ? collectionHTML() : bagTab === 'town' ? villageTabHTML() : `
    <div class="skill-box compact">
      <div class="skill-head"><b>🌱 농사 Lv.${f.level}</b><span>${f.next == null ? '최고 레벨' : `다음까지 ${f.need} XP`}</span></div>
      <div class="skill-bar"><i style="width:${f.pct}%"></i></div>
      <div class="grade-row">${grades}</div>
    </div>
    ${rows || '<div class="empty">가방이 비었어요.</div>'}`;
  openModal(`<h2>가방</h2><p>동화 <b>${S.me.coins} G</b> · 기력 <b>${S.me.stamina}</b>/${S.me.maxStamina || 100}</p>
    ${tabs}${inner}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

function openSeedPicker(cb) {
  const seeds = currentSeedList();
  const rows = seeds.map((id) => `<div class="row">${icon('seeds')}
    <div class="nm">${itemName(id)} ×${S.inventory[id]}<small>${CFG.crops[CFG.items[id].seed].growDays}일</small></div>
    <button data-seed="${id}">심기</button></div>`).join('');
  openModal(`<h2>무엇을 심을까요?</h2>${rows}<button class="close" data-close>취소</button>`);
  paintModalIcons();
  openSeedPicker.cb = cb;
}

function openHelp() {
  openModal(`<h2>조작 방법</h2>
    <p><b>PC</b> · WASD/방향키 이동 · Space 도구 사용 · E 상호작용 · 1~7 도구 · 클릭 이동/사용 · M 소리 · Enter 채팅</p>
    <p><b>모바일</b> · 왼쪽 조이스틱 이동 · A 버튼 도구/대화 · 아래 핫바로 도구 전환</p>
    <p><b>농사</b> · 괭이로 밭을 갈고 → 씨앗을 심고 → 매일 물을 주면 자라요 → 손으로 수확 → 출하 상자에 넣으면 다음 날 아침 정산!</p>
    <p><b>기력</b> · 도구를 쓸 때마다 줄어요. 빵이나 커피를 먹거나 침대에서 자면 회복돼요.</p>
    <p><b>마을</b> · 농장 아래쪽 큰길을 따라 오른쪽(동쪽) 끝까지 가면 마을이에요. 상점·회관·의뢰 게시판·강이 있어요.</p>
    <p><b>낚시</b> · 8번 낚싯대를 들고 강을 바라보며 A. 찌가 흔들리고 "!"가 뜨면 바로 누르고, 누르고 있으면 초록 막대가 올라가요. 물고기를 막대 안에 두면 끌려 와요.</p>
    <p><b>마을 회관</b> · 재료와 동화를 모아 5단계를 고치면 마을 축제가 열려요. 단계마다 기력·의뢰·절임통·전설의 물고기가 열려요.</p>
    <p><b>주민</b> · 하루 한 번 이야기하고 선물하면 친해져요. 하트 3·4·5개에 선물을 받아요.</p>
    <button class="close" data-close>알겠어요</button>`);
}

function openInvite() {
  openModal(`<h2>초대 코드</h2>
    <p>친구에게 이 코드를 보내면 같은 농장에서 함께 살 수 있어요.</p>
    <div class="big" style="font-size:34px;letter-spacing:8px;text-align:center;color:#3d5a2e">${session?.v || '-----'}</div>
    <button class="close" data-copy>코드 복사</button>
    <button class="close" data-close>닫기</button>`);
}

// ── v17 의뢰 게시판 · 회관 · 절임통 · 선물 · 도감 ──────────
function npcName(id) { return (CFG.villagers[id] || {}).name || id; }
function josa(word, a, b) {
  const ch = String(word).charCodeAt(String(word).length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return word + a;
  return word + ((ch - 0xac00) % 28 ? a : b);
}
function invOf(id) { return id === 'coins' ? (S?.me?.coins || 0) : (S?.inventory?.[id] || 0); }

function openBoard() {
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
    <p>오늘의 부탁이에요. 납품하면 바로 동화를 받고 주민과 더 친해져요. 의뢰는 매일 아침 새로 붙어요.</p>
    ${rows || '<div class="empty">오늘은 의뢰가 없어요.</div>'}
    <button class="close" data-close>닫기</button>`);
  paintModalIcons();
}

function openHall() {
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
    const rows = h.need.map((n) => {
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

function openJar(slot) {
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

function openGiftPicker(npc) {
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

let bagTab = 'items';
function collectionHTML() {
  const groups = [
    ['작물', Object.keys(CFG.crops)],
    ['물고기', Object.keys(CFG.fish)],
    ['절임', Object.keys(CFG.pickles)],
  ];
  const col = S.life?.collection || {};
  let got = 0, all = 0;
  const html = groups.map(([title, ids]) => {
    const cells = ids.map((id) => {
      all++;
      const c = col[id];
      if (c) got++;
      const desc = CFG.fish[id]?.desc || '';
      return `<div class="dex ${c ? 'got' : ''}" title="${c ? itemName(id) : '???'}">${icon(id, c ? '' : 'unknown')}
        <b>${c ? itemName(id) : '???'}</b><small>${c ? `${c.count}개 · ${c.first}일차${desc ? ' · ' + desc : ''}` : '아직 못 만났어요'}</small></div>`;
    }).join('');
    return `<h3>${title}</h3><div class="dex-grid">${cells}</div>`;
  }).join('');
  return `<p class="dex-count">도감 <b>${got}/${all}</b></p>${html}`;
}

function villageTabHTML() {
  const fr = S.life?.friends || {};
  const rows = Object.keys(CFG.villagerLife).map((id) => {
    const f = fr[id] || { hearts: 0, points: 0 };
    const v = CFG.villagers[id];
    return `<div class="row"><div class="nm"><b>${v.name}</b> <span class="hearts">${heartsText(f.hearts)}</span>
      <small>${v.role} · ${f.talked ? '오늘 이야기함' : '오늘 아직 못 만남'} · ${f.gifted ? '선물 완료' : '선물 가능'}</small></div></div>`;
  }).join('');
  const h = S.life?.hall || { stage: 0 };
  const fishing = S.life?.fishing || { caught: 0, cap: 4 };
  return `<h3>주민</h3>${rows}
    <h3>마을</h3>
    <div class="row"><div class="nm">마을 회관 <b>${h.stage}/5단계</b><small>${h.done ? '완성! 축제가 열렸어요' : `다음: ${h.next?.name} — ${h.next?.effect}`}</small></div></div>
    <div class="row"><div class="nm">오늘 낚시 <b>${fishing.caught}/${fishing.cap}마리</b><small>${fishing.legend ? '전설의 물고기가 나타나요' : '회관 4단계나 모모 하트 4개면 전설의 물고기가 나와요'}</small></div></div>`;
}

// ── HUD ─────────────────────────────────────────────────
const TOOL_META = {
  hoe: { name: '괭이', icon: 'hoe' },
  water: { name: '물', icon: 'water' },
  axe: { name: '도끼', icon: 'axe' },
  pickaxe: { name: '곡괭이', icon: 'pickaxe' },
  scythe: { name: '낫', icon: 'scythe' },
  seeds: { name: '씨앗', icon: 'seeds' },
  hand: { name: '손', icon: 'hand' },
  rod: { name: '낚싯대', icon: 'rod' },
};

function buildHotbar() {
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

function renderHUD() {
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

  const friends = $('#friends');
  const peers = [...G.peers.values()];
  friends.innerHTML = peers.map((p) => `<div class="friend">${p.name}</div>`).join('');

  const chip = $('#zone-chip');
  const zone = zoneName();
  if (zone) { chip.hidden = false; chip.textContent = zone; } else chip.hidden = true;
  updateLabels();
}

function renderFarmChip() {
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

let levelUpTimer = null;
function showLevelUp(title, sub, variant = 'skill') {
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

function zoneName() {
  if (!isMap()) return S?.me.slot === Number(G.scene.split(':')[1]) ? '우리 집' : '친구 집';
  const f = tileOfFeet();
  if (G.scene === 'farm') return inFarmTile(f.gx, f.gy) ? '공용 농장' : '우리 농장';
  if (f.gx >= 22) return '강가';
  if (f.gy >= 16 && f.gy <= 27 && f.gx >= 7 && f.gx <= 21) return '마을 광장';
  return '마을';
}

let labelLayer = null;
function updateLabels() {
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
  if (G.scene === 'farm') {
    for (const pl of S?.players || []) {
      const h = CFG.houses.find((x) => x.slot === pl.slot);
      if (!h) continue;
      want.push({ id: 'h' + pl.slot, text: `${pl.name}의 집`, x: h.doorX * T + 8, y: (h.y + h.h) * T - 18, house: true });
    }
    if (binNear()) want.push({ id: 'bin', text: '출하 상자', x: CFG.bin.x * T + 8, y: CFG.bin.y * T - 2 });
    const j = jarAhead();
    if (j >= 0) {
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
  for (const n of G.npcs) {
    if (G.scene !== 'village') continue;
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

function tickHud() {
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
}

let toastTimer = null;
function toast(msg, ms = 2600) {
  window.__toastTimer = toastTimer;
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

function pushChat(name, text, mine) {
  G.chat.push({ name, text, at: Date.now() });
  G.chat = G.chat.slice(-8);
  renderChatLog();
  const log = $('#chat-log');
  log.hidden = false;
  clearTimeout(pushChat.t);
  pushChat.t = setTimeout(() => { if ($('#chatbar').hidden) log.hidden = true; }, 8000);
}
function renderChatLog() {
  $('#chat-log').innerHTML = G.chat.map((c) => `<div><b>${c.name}</b> ${escapeHtml(c.text)}</div>`).join('');
}
function escapeHtml(s) { return s.replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m])); }

function toggleChat() {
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

function submitChat() {
  const input = $('#chat-input');
  const text = input.value.trim();
  if (!text || !ws || ws.readyState !== 1) { input.value = ''; return; }
  ws.send(JSON.stringify({ t: 'chat', text }));
  input.value = '';
  sfx('ui');
}

// ── 이벤트 ──────────────────────────────────────────────
function setupInput() {
  const KEY = {
    ArrowLeft: 'left', a: 'left', A: 'left',
    ArrowRight: 'right', d: 'right', D: 'right',
    ArrowUp: 'up', w: 'up', W: 'up',
    ArrowDown: 'down', s: 'down', S: 'down',
    Shift: 'shift',
  };
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (KEY[e.key]) { keys.add(KEY[e.key]); e.preventDefault(); return; }
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!$('#intro').hidden || e.repeat) return;
      useTool();
      return;
    }
    if (e.key === 'e' || e.key === 'E') { interact(); return; }
    if (/^[1-8]$/.test(e.key)) {
      const tool = Object.keys(TOOL_META)[Number(e.key) - 1];
      if (tool) setTool(tool);
      return;
    }
    if (e.key === 'Escape') { closeModal(); $('#morning').hidden = true; return; }
    if (e.key === 'Enter') {
      if (!$('#chatbar').hidden) { submitChat(); e.preventDefault(); return; }
    }
    if (e.key === 'm' || e.key === 'M') toggleMute();
  });
  window.addEventListener('keyup', (e) => {
    if (KEY[e.key]) keys.delete(KEY[e.key]);
  });
  window.addEventListener('blur', () => keys.clear());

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
    const eat = e.target.closest('[data-eat]');
    if (eat) {
      const res = await action('eat', { item: eat.dataset.eat });
      if (res?.ok) { sfx('harvest'); toast('기력이 회복됐어요'); }
      openBag();
      return;
    }
    const bagT = e.target.closest('[data-bag-tab]');
    if (bagT) { bagTab = bagT.dataset.bagTab; openBag(); return; }
    const deliver = e.target.closest('[data-deliver]');
    if (deliver) {
      deliver.disabled = true;
      const res = await action('request', { slot: Number(deliver.dataset.deliver) });
      if (res?.delivered) {
        sfx('coin');
        toast(`${npcName(res.delivered.npc)}의 부탁을 들어줬어요! +${res.delivered.reward} G`);
        onHeart(res.heart);
      }
      openBoard();
      return;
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
          return;
        }
        const what = res.donated.item === 'coins' ? res.donated.qty.toLocaleString() + '동화' : itemName(res.donated.item) + ' ' + res.donated.qty + '개';
        toast(`${josa(what, '을', '를')} 회관에 냈어요`);
      }
      openHall();
      return;
    }
    if (e.target.closest('[data-replay-ending]')) { closeModal(); showEnding(true); return; }
    const buyJar = e.target.closest('[data-buy-jar]');
    if (buyJar) {
      buyJar.disabled = true;
      const res = await action('buyJar', {});
      if (res?.jar) { sfx('upgrade'); toast(`절임통 ${res.jar.slot + 1}호를 들였어요. 농장 출하 상자 옆에 있어요`); }
      openShop('tools');
      return;
    }
    const jp = e.target.closest('[data-jar-put]');
    if (jp) {
      const res = await action('jarPut', { slot: Number(jp.dataset.jarPut), item: jp.dataset.item });
      if (res?.jarPut) { sfx('splash'); toast(`${josa(itemName(res.jarPut.item), '을', '를')} 절이기 시작했어요. 내일 아침이면 익어요`); }
      closeModal();
      return;
    }
    const jt = e.target.closest('[data-jar-take]');
    if (jt) {
      const res = await action('jarTake', { slot: Number(jt.dataset.jarTake) });
      if (res?.jarTake) { sfx('harvest'); toast(`${res.jarTake.name} 완성! 가방에 넣었어요`); }
      closeModal();
      return;
    }
    const gf = e.target.closest('[data-gift]');
    if (gf) {
      const npc = gf.dataset.gift;
      const res = await action('gift', { npc, item: gf.dataset.item });
      closeModal();
      if (res?.gift) {
        const v = CFG.villagers[npc];
        showDialogue(v.name, v.role, res.gift.reply, npc);
        sfx(res.gift.taste === 'loved' || res.gift.taste === 'liked' ? 'harvest' : 'ui');
        onHeart(res.heart);
      }
      return;
    }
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
  $('#help-btn').addEventListener('click', openHelp);
  $('#invite-btn').addEventListener('click', openInvite);
  $('#bag-btn').addEventListener('click', () => { if (S) openBag(); });
  $('#dlg-close').addEventListener('click', () => { $('#dialogue').hidden = true; });
  $('#dlg-gift').addEventListener('click', () => {
    const npc = $('#dialogue').dataset.npc;
    if (!npc) return;
    $('#dialogue').hidden = true;
    openGiftPicker(npc);
  });
  // 낚시 릴 — 누르고 있는 동안 막대가 올라갑니다
  window.addEventListener('keyup', (e) => { if (e.key === ' ' || e.code === 'Space') G.fishHold = false; });
  window.addEventListener('pointerup', () => { G.fishHold = false; });
  window.addEventListener('pointercancel', () => { G.fishHold = false; });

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
  window.addEventListener('resize', () => { resize(); updateOrientationHint(); });
  window.addEventListener('orientationchange', () => { setTimeout(() => { resize(); updateOrientationHint(); }, 150); });
  PORTRAIT_MQ.addEventListener?.('change', updateOrientationHint);
  $('#rotate-continue').addEventListener('click', () => {
    rotateDismissed = true;
    updateOrientationHint();
    toast('세로 화면으로 계속해요. 가로로 돌리면 더 넓게 보여요');
  });
  updateOrientationHint();
}

let canvasTap = null;
function onCanvasTap(e) {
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

function setupJoystick() {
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

function setupActionButton() {
  const btn = $('#action-btn');
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx('ui'); anyAction(); });
}

function toggleMute() {
  muted = !muted;
  localStorage.setItem('cozy-v6-mute', muted ? '1' : '0');
  $('#mute-btn').textContent = muted ? '✕' : '♪';
  if (!muted) sfx('ui');
}

// ── 메인 루프 ───────────────────────────────────────────
let last = performance.now();
let clockAt = 0;
let peerGhostAt = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  if (S) {
    updateFishing(dt);
    if (!G.sleeping && !modalOpen() && !G.poseLock && !FISHING.phase && !G.warping) movePlayer(dt);
    else if (!G.poseLock) { G.player.moving = false; G.player.anim += dt; }
    updateNPCs(dt);
    updateDust(dt);
    updateFx(dt);
    if (G.swing > 0 && !G.freezeSwing) G.swing = Math.max(0, G.swing - dt);
    if (G.pending && performance.now() >= G.pending.at) {
      const job = G.pending;
      G.pending = null;
      try { job.fn(); } catch (e) { /* noop */ }
    }
    setCamera(dt);
    render(t);
    tickHud();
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

// ── 시작 ────────────────────────────────────────────────
async function loadConfig() {
  const res = await fetch('/api/config');
  const data = await res.json();
  CFG = data.config;
  TILES = await ART.buildTiles();
  DECOR = await ART.buildDecor();
  OBJS = await ART.buildObjects();
  CHARS = await ART.buildChars();
  ICONS = await ART.buildIcons();
  CROP_ART = await ART.buildCrops(CFG.crops);

  buildCollision();
  initNPCs();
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
      session = JSON.parse(saved);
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

  // 테스트/디버그용
  window.__game = {
    G, CFG, CLK, get cfg() { return CFG; },
    get state() { return S; },
    get npcs() { return G.npcs; },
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
    goScene, openBoard, openHall, openJar, openGiftPicker, showEnding, waterAhead,
    get fishing() { return { ...FISHING }; },
    fishingPress, beginReel,
    fishNearlyWon() { if (FISHING.phase === 'reel') FISHING.progress = 0.995; },
    biteNow() { if (FISHING.phase === 'wait') FISHING.biteAt = 0; },
    setFishHold(v) { G.fishHold = !!v; },
    sleep: trySleep,
    scene(s) { G.scene = s; G.cam.init = false; },
    renderNow: () => render(performance.now()),
    itemName, OBS,
    get tile() { return T; },
    get TILES() { return TILES; },
    get OBJS() { return OBJS; },
    get ICONS() { return ICONS; },
    get CROP_ART() { return CROP_ART; },
    get CHARS() { return CHARS; },
  };
}

boot();
