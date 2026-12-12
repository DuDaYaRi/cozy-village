// v21 3단계 실서버 검수 캡처 — PC(1440×860)·모바일 가로(844×390)
// 사용: node tests/v21-stage3-live-shots.mjs [OUT_DIR]
// 실서버에 임시 마을을 하나 만들고, 비 오는 날까지 하루를 넘겨 연출을 확인한 뒤 정리 목록을 출력합니다.
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';
import { weatherOf } from '../public/js/weather.js';

const BASE = process.env.LIVE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.argv[2] || '/workspace/downloads/cozy-village-v21-stage3';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function openPage(viewport, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
const G = (page, fn, arg) => page.evaluate(fn, arg);

// ── PC: 마을 만들기 ─────────────────────────────────────
const pc = await openPage({ width: 1440, height: 860 });
await pc.page.fill('#name-input', '삼단계검수');
await pc.page.click('#enter-btn');
await pc.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
await sleep(1200);
const info = await G(pc.page, () => ({
  code: window.__game.state.village.code,
  day: window.__game.state.day,
  weather: window.__game.weather,
  token: JSON.parse(localStorage.getItem('cozy-v6-session')),
}));
log(`마을 ${info.code} · ${info.day}일차 · 오늘 ${info.weather.today} · 내일 ${info.weather.tomorrow}`);

await pc.page.screenshot({ path: `${OUT}/pc-01-farm.png` });

// 이모티콘
await pc.page.click('canvas#game', { position: { x: 700, y: 400 } });
await pc.page.keyboard.press('KeyZ');
await sleep(250);
await pc.page.screenshot({ path: `${OUT}/pc-02-emote.png` });

// 마을 광장(생활 흔적 자리)
await G(pc.page, () => window.__game.scene('village'));
await G(pc.page, () => window.__game.teleportTile(12, 23));
await sleep(1200);
await pc.page.screenshot({ path: `${OUT}/pc-03-village.png` });

// ── 친구(모바일) 입장 → 이모티콘·건네기 ──────────────────
const mo = await openPage({ width: 844, height: 390 }, { mobile: true });
await mo.page.click('.tab[data-tab="join"]');
await mo.page.fill('#code-input', info.code);
await mo.page.fill('#name-input', '지은');
await mo.page.click('#enter-btn');
await mo.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
await sleep(1500);
await mo.page.screenshot({ path: `${OUT}/mo-01-farm.png` });

// 둘을 광장 같은 자리로(같은 장면이어야 서로 보입니다)
await G(pc.page, () => window.__game.scene('village'));
await G(pc.page, () => window.__game.teleportTile(12, 22));
await G(mo.page, () => window.__game.scene('village'));
await G(mo.page, () => window.__game.teleportTile(13, 22));
await sleep(900);
await pc.page.keyboard.press('KeyV');
await mo.page.evaluate(() => { const b = document.getElementById('emote-btn'); b.style.display = 'grid'; });
await mo.page.click('#emote-btn');
await sleep(300);
await mo.page.click('#emote-bar [data-emote="hi"]');
await sleep(500);
await pc.page.screenshot({ path: `${OUT}/pc-04-emote-pair.png` });
await mo.page.screenshot({ path: `${OUT}/mo-02-emote.png` });

// 가방 건네기 버튼
await G(pc.page, () => window.__game.openBag());
await sleep(400);
await pc.page.screenshot({ path: `${OUT}/pc-05-give.png` });
await pc.page.keyboard.press('Escape');

// ── 비 오는 날까지 하루 넘기기 — 혼자만 접속한 상태여야 바로 아침이 됩니다 ──
const moSession = await G(mo.page, () => localStorage.getItem('cozy-v6-session'));
await mo.ctx.close();
let day = info.day;
let rainDay = 0;
for (let d = day + 1; d <= day + 14; d++) if (weatherOf(info.code, d) === 'rain') { rainDay = d; break; }
log(`비 오는 날: ${rainDay || '없음'}`);
const auth = { v: info.token.v, p: info.token.p, t: info.token.t };
while (rainDay && day < rainDay) {
  const r = await fetch(BASE + '/api/sleep', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(auth),
  }).then((x) => x.json()).catch(() => ({}));
  if (!r || !r.ok) { log('잠자기 실패', JSON.stringify(r).slice(0, 160)); break; }
  if (r.mode === 'dream' || !r.day) { log('친구가 깨어 있어 아침이 오지 않음'); break; }
  day = r.day;
  await sleep(250);
}
await G(pc.page, () => window.__game.refresh());
await sleep(1200);
// 아침 정산 창이 떠 있으면 닫고 장면을 봅니다(날씨 줄은 로그로 확인)
try { await pc.page.click('#morning-ok', { timeout: 2000 }); } catch { /* 없으면 그냥 */ }
await G(pc.page, () => window.__game.scene('village'));
await G(pc.page, () => window.__game.teleportTile(12, 23));
await sleep(1500);
const live = await G(pc.page, () => ({ day: window.__game.state.day, weather: window.__game.weather, wet: window.__game.rainWet() }));
log(`지금 ${live.day}일차 · ${JSON.stringify(live.weather)} · wet=${live.wet.toFixed(2)}`);
await pc.page.screenshot({ path: `${OUT}/pc-06-rain.png` });

// 모바일 비 오는 날 — 저장해 둔 세션으로 다시 열어 이어서 봅니다.
const mo2 = await openPage({ width: 844, height: 390 }, { mobile: true });
await mo2.page.addInitScript((ses) => { if (ses) localStorage.setItem('cozy-v6-session', ses); }, moSession);
await mo2.page.goto(BASE, { waitUntil: 'networkidle' });
await mo2.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
await sleep(1500);
try { await mo2.page.click('#morning-ok', { timeout: 2000 }); } catch { /* 없으면 그냥 */ }
await G(mo2.page, () => window.__game.scene('village'));
await G(mo2.page, () => window.__game.teleportTile(12, 23));
await sleep(1600);
await mo2.page.screenshot({ path: `${OUT}/mo-03-rain.png` });

// 건강 검진
const health = await (await fetch(BASE + '/health')).json();
const wx = await G(pc.page, () => document.getElementById('clock-weather')?.title || '');
log(`health: ${JSON.stringify(health)}`);
log(`날씨 툴팁: ${wx}`);
log(`페이지 오류: ${errors.length ? errors.slice(0, 3).join(' | ') : '없음'}`);
log(`\n삭제할 임시 마을: ${info.code}`);
await pc.ctx.close();
await mo2.ctx.close();
await browser.close();
