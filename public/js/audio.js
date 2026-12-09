// 포근한 마을 — Web Audio 효과음과 음소거
import { $ } from './core.js';

// ── 사운드 ───────────────────────────────────────────────
export let AC = null, muted = localStorage.getItem('cozy-v6-mute') === '1';
export function audio() {
  if (!AC) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    AC = new Ctx();
  }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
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
  o.connect(g).connect(ac.destination);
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
  src.connect(f).connect(g).connect(ac.destination);
  src.start();
  src.stop(ac.currentTime + dur);
}
export const SFX = {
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
export function sfx(name) { if (!muted && SFX[name]) SFX[name](); }

export function toggleMute() {
  muted = !muted;
  localStorage.setItem('cozy-v6-mute', muted ? '1' : '0');
  $('#mute-btn').textContent = muted ? '✕' : '♪';
  if (!muted) sfx('ui');
}
