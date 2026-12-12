// 포근한 마을 — Web Audio 효과음과 음소거
import { $ } from './core.js';

// ── 사운드 ───────────────────────────────────────────────
export let AC = null, muted = localStorage.getItem('cozy-v6-mute') === '1';
// v18 ⑤ — AudioContext 는 사용자 제스처(첫 키·첫 터치) 안에서만 만들고 깨웁니다.
// 그 전에 나는 소리(걷기 루프의 발소리 등)는 조용히 건너뜁니다. 제스처 밖에서 만든 컨텍스트는
// 브라우저가 'suspended' 로 묶어 두어, 이후 소리가 한동안 안 나는 문제가 있었습니다.
let unlocked = false;
let master = null;
let bgmGain = null;          // v21 — BGM 전용 버스(효과음과 따로 조절)
export function unlockAudio() {
  unlocked = true;
  const ac = ensureContext();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  if (bgmWanted) startScheduler();
}
function ensureContext() {
  if (!AC) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    AC = new Ctx();
    // 마스터 버스: 모든 소리 → 게인 → 컴프레서 → 출력. 소리가 겹쳐도 찢어지지 않게 눌러 줍니다.
    const gain = AC.createGain();
    gain.gain.value = 0.9;
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    gain.connect(comp).connect(AC.destination);
    master = gain;
    // v21 BGM 버스 — 효과음보다 12dB 낮게 깔립니다. 비 올 때는 여기서 한 번 더 줄입니다.
    bgmGain = AC.createGain();
    bgmGain.gain.value = BGM_VOL;
    bgmGain.connect(master);
  }
  return AC;
}
export function audio() {
  if (!unlocked) return null;
  const ac = ensureContext();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  return ac;
}
export function audioState() { return { unlocked, ctx: AC ? AC.state : null, master: !!master }; }
export function tone(freq, dur, type = 'square', vol = 0.04, to = null) {
  const ac = audio();
  if (!ac) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ac.currentTime);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(40, to), ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(master || ac.destination);
  o.start(); o.stop(ac.currentTime + dur + 0.02);
}
export let noiseBuf = null;
export function noise(dur, freq, vol = 0.05, type = 'lowpass') {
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
  src.connect(f).connect(g).connect(master || ac.destination);
  src.start();
  src.stop(ac.currentTime + dur);
}
const jit = (v) => v * (0.9 + Math.random() * 0.2);
export const SFX = {
  step: () => noise(0.05, 500, 0.025),
  // v18 ⑤ — 지면별 발소리 4종. 매번 필터·볼륨을 ±10% 흔들어 같은 소리가 기계처럼 반복되지 않게 합니다.
  'step-grass': () => noise(0.06, jit(1100), jit(0.02), 'lowpass'),
  'step-dirt': () => noise(0.05, jit(480), jit(0.028), 'lowpass'),
  'step-stone': () => { noise(0.035, jit(2300), jit(0.02), 'bandpass'); tone(jit(190), 0.03, 'triangle', 0.012); },
  'step-wood': () => { tone(jit(150), 0.06, 'triangle', jit(0.03), 95); noise(0.03, jit(1300), 0.01, 'lowpass'); },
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
  // v19 — 아이템이 가방에 들어가는 순간(입력 즉시) 톡 하는 소리. 도구 타격음은 타격 시점에 따로 납니다.
  pickup: () => { tone(990, 0.05, 'triangle', 0.03, 1320); setTimeout(() => tone(1480, 0.04, 'triangle', 0.02), 45); },
  coin: () => { tone(1180, 0.05, 'square', 0.025); setTimeout(() => tone(1560, 0.05, 'square', 0.02), 55); },
  levelup: () => {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'triangle', 0.05), i * 85));
  },
  upgrade: () => {
    noise(0.12, 900, 0.05);
    [392, 523, 659].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.035), 60 + i * 80));
  },
};
export function sfx(name) { if (!muted && SFX[name]) SFX[name](); }

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('cozy-v6-mute', muted ? '1' : '0');
  $('#mute-btn').textContent = muted ? '✕' : '♪';
  if (muted) {
    // v21 — 음소거하면 BGM 스케줄러도 멈춘다(울리지 않는 음표를 쌓지 않게).
    clearInterval(bgmTimer); bgmTimer = null;
    if (master && AC) {
      try {
        master.gain.cancelScheduledValues(AC.currentTime);
        master.gain.setValueAtTime(master.gain.value, AC.currentTime);
        master.gain.linearRampToValueAtTime(0.0001, AC.currentTime + 0.15);
      } catch { /* noop */ }
    }
  } else {
    if (master && AC) {
      try {
        master.gain.cancelScheduledValues(AC.currentTime);
        master.gain.setValueAtTime(master.gain.value, AC.currentTime);
        master.gain.linearRampToValueAtTime(0.9, AC.currentTime + 0.15);
      } catch { /* noop */ }
    }
    startScheduler();
    sfx('ui');
  }
}

// ── v21 · 코드로 연주하는 BGM ───────────────────────────────
// 외부 음원 없이 MIDI 음표 배열을 8분음표 칸(8마디 × 3박 × 2 = 48칸)에 미리 담아 두고,
// 25ms 타이머가 0.15초 앞을 예약해 연주합니다. 나무·사인·삼각파 세 겹이면 충분히 잔잔합니다.
const BGM_VOL = 0.25;
const LOOKAHEAD = 0.15;
const TICK_MS = 25;
const MOOD_VOL = { day: 1, evening: 0.8, night: 0.62 };
const RAIN_DUCK = 0.708;          // -3dB
const midiF = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** [midi, beat, len] → 48칸 배열. beat/len 은 박(3박 = 6칸). */
function buildSong(def) {
  const byStep = Array.from({ length: 48 }, () => []);
  const put = (list, type, vol) => {
    for (const [m, beat, len] of list) {
      const s = Math.round(beat * 2) % 48;
      byStep[s].push({ m, type, vol, len: Math.max(0.18, len * (30 / def.bpm) * 1.15) });
    }
  };
  put(def.mel, 'triangle', 0.055);
  put(def.bass, 'sine', 0.075);
  put(def.pad || [], 'triangle', 0.02);
  return { bpm: def.bpm, byStep };
}

const SONGS = {
  day: buildSong({
    bpm: 84,
    mel: [
      [71, 0, 1], [74, 1, 1], [71, 2, 0.5], [69, 2.5, 0.5], [67, 3, 1.5], [66, 4.5, 0.5], [69, 5, 1],
      [74, 6, 1], [71, 7, 1], [69, 8, 2], [67, 9, 1], [71, 10, 1], [74, 11, 1], [71, 12, 1],
      [69, 13, 0.5], [67, 13.5, 0.5], [66, 14, 1], [64, 15, 2], [67, 17, 1], [69, 18, 1], [71, 19, 1],
      [74, 20, 1.5], [71, 21.5, 0.5], [69, 22, 1], [67, 23, 1],
    ],
    bass: [[55, 0, 1], [62, 1, 2], [50, 3, 3], [57, 6, 3], [55, 9, 3], [62, 12, 3], [50, 15, 3], [57, 18, 3], [55, 21, 3]],
    pad: [[55, 0, 3], [59, 0, 3], [54, 3, 3], [57, 3, 3], [55, 6, 3], [59, 6, 3], [54, 9, 3], [57, 9, 3]],
  }),
  evening: buildSong({
    bpm: 72,
    mel: [
      [72, 0, 1.5], [71, 1.5, 0.5], [69, 2, 1], [67, 3, 2], [62, 5, 1], [64, 6, 2], [67, 8, 1],
      [69, 9, 1], [71, 10, 2], [69, 12, 1], [67, 13, 2], [64, 15, 1], [62, 16, 3],
      [67, 19, 1], [69, 20, 1], [67, 21, 2], [64, 23, 1],
    ],
    bass: [[48, 0, 3], [55, 3, 3], [50, 6, 3], [55, 9, 3], [48, 12, 3], [55, 15, 3], [50, 18, 3], [55, 21, 3]],
  }),
  night: buildSong({
    bpm: 60,
    mel: [
      [64, 0, 2], [67, 2, 1], [66, 3, 3], [62, 6, 1], [64, 7, 2], [59, 9, 1],
      [64, 12, 1], [67, 13, 1], [71, 14, 2], [66, 16, 3], [64, 19, 1], [62, 20, 2], [59, 22, 1],
    ],
    bass: [[52, 0, 3], [50, 3, 3], [57, 6, 3], [52, 9, 3], [52, 12, 3], [50, 15, 3], [57, 18, 3], [52, 21, 3]],
    pad: [[55, 0, 3], [59, 0, 3], [54, 3, 3], [57, 3, 3], [55, 6, 3], [59, 6, 3], [54, 9, 3], [57, 9, 3]],
  }),
};

export const moodFor = (minute) => {
  const m = ((Number(minute) || 0) % 1440 + 1440) % 1440;
  if (m >= 360 && m < 1020) return 'day';
  if (m >= 1020 && m < 1200) return 'evening';
  return 'night';
};

let bgmTimer = null;
let bgmWanted = false;
let mood = 'day';
let pendingMood = null;
let nextNoteTime = 0;
let step = 0;
let bgmDuck = 1;

function voice(ac, n, when) {
  if (!bgmGain) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = n.type;
  o.frequency.setValueAtTime(midiF(n.m), when);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(n.vol * MOOD_VOL[mood], when + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, when + n.len);
  o.connect(g).connect(bgmGain);
  o.start(when);
  o.stop(when + n.len + 0.06);
}

function tickBgm() {
  const ac = AC;
  if (!ac || muted) return;
  const now = ac.currentTime;
  if (nextNoteTime < now - 0.1) nextNoteTime = now + 0.05;   // 탭이 쉬다 돌아오면 밀린 음표는 버립니다
  nextNoteTime = Math.max(now + 0.02, nextNoteTime);
  while (nextNoteTime < now + LOOKAHEAD) {
    if (step % 6 === 0 && pendingMood) { mood = pendingMood; pendingMood = null; }
    const song = SONGS[mood];
    for (const n of song.byStep[step % 48]) voice(ac, n, nextNoteTime);
    nextNoteTime += (30 / song.bpm);
    step = (step + 1) % 48;
  }
}

function startScheduler() {
  if (bgmTimer || muted || !unlocked) return;
  const ac = ensureContext();
  if (!ac) return;
  if (nextNoteTime < ac.currentTime) nextNoteTime = ac.currentTime + 0.1;
  bgmTimer = setInterval(tickBgm, TICK_MS);
}

/** 게임 시작 시 한 번. 첫 제스처 전이면 기다렸다가 unlockAudio 에서 시작합니다. */
export function startBgm() {
  bgmWanted = true;
  if (unlocked) startScheduler();
}

/** 낮/저녁/밤 — 마디 경계에서만 실제로 바뀝니다. */
export function setBgmMood(m) {
  if (!MOOD_VOL[m] || m === mood || m === pendingMood) return;
  pendingMood = m;
}

export function stopAll() {
  clearInterval(bgmTimer);
  bgmTimer = null;
  bgmWanted = false;
  stopRain(true);
}

// ── v21 · 빗소리 앰비언스 ─────────────────────────────────
let rainBuf = null;
let rainOn = false;
let rainSrc = null;
let rainGain = null;
let rainLfo = null;

function ensureRainBuf(ac) {
  if (rainBuf) return rainBuf;
  const len = Math.floor(ac.sampleRate * 4);
  rainBuf = ac.createBuffer(1, len, ac.sampleRate);
  const d = rainBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    // 살짝 눌러 둔 노이즈 — 쏴아가 아니라 자글자글한 빗소리에 가깝게.
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28;
    d[i] = last * 0.9 + white * 0.1;
  }
  return rainBuf;
}

function fade(param, to, sec) {
  const ac = AC;
  if (!ac) return;
  const now = ac.currentTime;
  try {
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + sec);
  } catch { /* noop */ }
}

function startRain() {
  const ac = audio();
  if (!ac || rainSrc) return;
  const src = ac.createBufferSource();
  src.buffer = ensureRainBuf(ac);
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1200;
  filter.Q.value = 0.7;
  const g = ac.createGain();
  g.gain.value = 0.0001;
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = 0.08;
  depth.gain.value = 0.05;
  lfo.connect(depth).connect(g.gain);
  src.connect(filter).connect(g).connect(master || ac.destination);
  src.start();
  lfo.start();
  fade(g.gain, 0.22, 1.5);
  rainSrc = src; rainGain = g; rainLfo = lfo;
  bgmDuck = RAIN_DUCK;
  if (bgmGain) fade(bgmGain.gain, BGM_VOL * bgmDuck, 1.2);
}

function stopRain(immediate = false) {
  if (!rainSrc) { rainOn = false; return; }
  const g = rainGain, src = rainSrc, lfo = rainLfo;
  rainSrc = null; rainGain = null; rainLfo = null;
  rainOn = false;
  bgmDuck = 1;
  if (bgmGain) fade(bgmGain.gain, BGM_VOL, 1.2);
  if (!g) { try { src.stop(); } catch { /* noop */ } return; }
  fade(g.gain, 0.0001, immediate ? 0.2 : 1.5);
  setTimeout(() => {
    try { src.stop(); } catch { /* noop */ }
    try { lfo.stop(); } catch { /* noop */ }
  }, immediate ? 260 : 1600);
}

/** 비 오는 날 켜고, 그치면 끕니다. 같은 값이면 아무 일도 하지 않습니다. */
export function setRain(on) {
  if (!!on === rainOn) return;
  rainOn = !!on;
  if (rainOn) startRain(); else stopRain();
}

export function bgmState() {
  return { wanted: bgmWanted, running: !!bgmTimer, mood, pending: pendingMood, rain: rainOn, duck: bgmDuck };
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!AC) return;
    if (document.hidden) {
      clearInterval(bgmTimer); bgmTimer = null;
      AC.suspend().catch(() => {});
    } else {
      AC.resume().then(() => {
        nextNoteTime = AC.currentTime + 0.1;
        if (bgmWanted) startScheduler();
        if (rainOn && !rainSrc) { rainOn = false; setRain(true); }
      }).catch(() => {});
    }
  });
  window.addEventListener('pagehide', () => { clearInterval(bgmTimer); bgmTimer = null; });
}
