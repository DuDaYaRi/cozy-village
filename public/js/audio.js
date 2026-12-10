// 포근한 마을 — Web Audio 효과음과 음소거
import { $ } from './core.js';

// ── 사운드 ───────────────────────────────────────────────
export let AC = null, muted = localStorage.getItem('cozy-v6-mute') === '1';
// v18 ⑤ — AudioContext 는 사용자 제스처(첫 키·첫 터치) 안에서만 만들고 깨웁니다.
// 그 전에 나는 소리(걷기 루프의 발소리 등)는 조용히 건너뜁니다. 제스처 밖에서 만든 컨텍스트는
// 브라우저가 'suspended' 로 묶어 두어, 이후 소리가 한동안 안 나는 문제가 있었습니다.
let unlocked = false;
let master = null;
export function unlockAudio() {
  unlocked = true;
  const ac = ensureContext();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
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
  if (!muted) sfx('ui');
}
