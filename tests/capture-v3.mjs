// 포근한 마을 v3 — 보고용 스크린샷 촬영
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = '/workspace/downloads/cozy-village-v3';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function setClock(page, minute) {
  await page.evaluate(async (m) => {
    const s = JSON.parse(localStorage.getItem('cozy-village-session'));
    await fetch('/api/debug/clock', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...s, minute: m }),
    });
  }, minute);
  await sleep(3600);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', '유준');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])');
  await sleep(1200);
  const code = await page.evaluate(() => window.__cozy.state.village.code);

  // 친구 합류 (마을에 두 집이 보이도록)
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE, { waitUntil: 'networkidle' });
  await p2.click('.tab[data-tab="join"]');
  await p2.fill('#code-input', code);
  await p2.fill('#name-input', '지우');
  await p2.click('.pick[data-char="girl"]');
  await p2.click('#enter-btn');
  await p2.waitForSelector('#hud:not([hidden])');
  await sleep(900);
  await p2.evaluate(() => { window.__cozy.G.pos.x = 760; window.__cozy.G.pos.y = 700; });

  // 텃밭: 여러 단계의 작물
  await page.evaluate(async () => {
    for (const seed of ['seed-c-turnip', 'seed-c-strawberry', 'seed-c-sunflower', 'seed-c-corn']) {
      await window.__cozy.action('grantseed', { seed, n: 3 });
    }
  });
  await page.evaluate(async () => {
    const C = window.__cozy;
    await C.action('plant', { plot: 0, seed: 'seed-c-turnip' });
    await C.action('plant', { plot: 1, seed: 'seed-c-strawberry' });
    await C.action('plant', { plot: 2, seed: 'seed-c-sunflower' });
    await C.action('plant', { plot: 3, seed: 'seed-c-turnip' });
    await C.action('water', { plot: 0 });
    await C.action('water', { plot: 1 });
    await C.action('water', { plot: 2 });
  });
  await sleep(600);
  for (let i = 0; i < 3; i++) {
    await page.evaluate(async () => { await window.__cozy.action('endday'); });
    await sleep(700);
  }
  // plot0: 3일 물 → 다 자람, plot1: 4일 중 3, plot2: 5일 중 3
  await page.evaluate(async () => {
    await window.__cozy.action('water', { plot: 1 });
  });
  await setClock(page, 600);

  // 1. 아침 마을 (두 집 + 시계)
  await page.evaluate(() => { window.__cozy.G.pos.x = 900; window.__cozy.G.pos.y = 720; });
  await sleep(600);
  await page.screenshot({ path: `${OUT}/1-아침-마을.png` });

  // 2. 텃밭 농사
  await page.evaluate(() => { window.__cozy.G.pos.x = 320; window.__cozy.G.pos.y = 900; });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/2-텃밭-농사.png` });

  // 3. 서쪽 숲길 (저녁)
  await setClock(page, 1080);
  await page.evaluate(() => { window.__cozy.G.pos.x = 180; window.__cozy.G.pos.y = 980; });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/3-숲길-저녁.png` });

  // 4. 동쪽 꽃언덕 (저녁)
  await page.evaluate(() => { window.__cozy.G.pos.x = 2120; window.__cozy.G.pos.y = 860; });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/4-꽃언덕-저녁.png` });

  // 5. 남쪽 물가 (밤, 등불)
  await setClock(page, 1280);
  await page.evaluate(() => { window.__cozy.G.pos.x = 1760; window.__cozy.G.pos.y = 1368; });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/5-물가-밤.png` });

  // 6. 가판대 오늘의 진열
  await page.evaluate(() => { window.__cozy.G.pos.x = 900; window.__cozy.G.pos.y = 520; });
  await sleep(500);
  await page.evaluate(() => { document.querySelector('#shop-btn').click(); });
  await sleep(500);
  await page.click('[data-shoptab="daily"]');
  await sleep(500);
  await page.screenshot({ path: `${OUT}/6-가판대-오늘의-진열.png` });
  await page.evaluate(() => document.querySelector('#modal-body [data-close]').click());
  await sleep(400);

  // 7. 도감
  await page.evaluate(() => document.querySelector('#codex-btn').click());
  await sleep(600);
  await page.screenshot({ path: `${OUT}/7-도감.png` });
  await page.evaluate(() => document.querySelector('#modal-body [data-close]').click());
  await sleep(300);

  // 8. 모바일 마을 (유준 님 시선 그대로)
  const sess = await page.evaluate(() => JSON.parse(localStorage.getItem('cozy-village-session')));
  const mctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  await mctx.addInitScript((s) => localStorage.setItem('cozy-village-session', JSON.stringify(s)), sess);
  const mp = await mctx.newPage();
  await mp.goto(BASE, { waitUntil: 'networkidle' });
  await mp.waitForSelector('#hud:not([hidden])');
  await sleep(1600);
  await mp.evaluate(() => { window.__cozy.G.pos.x = 900; window.__cozy.G.pos.y = 700; });
  await sleep(600);
  await mp.screenshot({ path: `${OUT}/8-모바일-마을.png` });

  console.log('errors', errs.length ? errs : 'none');
  console.log('saved', fs.readdirSync(OUT).join(', '));
} finally {
  await browser.close();
}
