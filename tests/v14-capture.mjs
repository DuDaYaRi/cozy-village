// v14 돌길·잔디 경계 어우러짐 캡처 — 집 앞 돌길·농장 길목·광장+잡화점·다리·모바일 가로
// 사용: SHOT=/workspace/downloads/cozy-village-cozy-tone-v2 sh tests/run-local.sh tests/v14-capture.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-cozy-tone-v2';
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function newPage(opts, tag) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(`${tag}: ${e.message}`); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${tag}: ${m.text()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.fill('#name-input', '유준');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 12000 });
  await page.waitForFunction(() => window.__game && window.__game.state);
  await page.waitForTimeout(900);
  return page;
}

async function go(page, gx, gy, minute = 600, dir = 'down') {
  await page.evaluate(async ([x, y, m, d]) => {
    const g = window.__game;
    await g.setClock(m);
    g.teleportTile(x, y);
    g.face(d);
    await g.refresh();
    document.getElementById('toast').hidden = true;
    document.getElementById('dialogue').hidden = true;
  }, [gx, gy, minute, dir]);
  await page.waitForTimeout(650);
}

const page = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'desktop');
await page.evaluate(() => { document.getElementById('toast').hidden = true; });

// 집 앞 돌길
await go(page, 11, 9, 600);
await page.screenshot({ path: `${SHOT}/01-house-path.png` });

// 큰 길 (1칸 폭이 넓게 보이는 자리)
await go(page, 22, 33, 700);
await page.screenshot({ path: `${SHOT}/02-main-road.png` });

// 농장 길목 (x=3 세로 흙길 + x=5..7 가로)
await go(page, 6, 15, 640);
await page.screenshot({ path: `${SHOT}/03-farm-lane.png` });

// 광장 + 잡화점
await go(page, 42, 20, 720);
await page.screenshot({ path: `${SHOT}/04-plaza-shop.png` });

// 광장 남서 모서리 (둥글림 확인)
await go(page, 39, 26, 720);
await page.screenshot({ path: `${SHOT}/05-plaza-corner.png` });

// 다리
await go(page, 52, 21, 760, 'right');
await page.screenshot({ path: `${SHOT}/06-bridge.png` });

// 저녁 · 밤
await go(page, 14, 8, 1290);
await page.screenshot({ path: `${SHOT}/07-evening.png` });
await go(page, 30, 22, 1400);
await page.screenshot({ path: `${SHOT}/08-night.png` });

// v13과 같은 자리 (Before/After 비교 시트용)
await go(page, 20, 15, 640);
await page.screenshot({ path: `${SHOT}/_match-farm.png` });
await go(page, 41, 19, 700);
await page.screenshot({ path: `${SHOT}/_match-plaza.png` });
await go(page, 44, 13, 720);
await page.screenshot({ path: `${SHOT}/_match-shop.png` });
await go(page, 52, 21, 760, 'right');
await page.screenshot({ path: `${SHOT}/_match-bridge.png` });

// 모바일 가로
const mp = await newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'mobile');
await go(mp, 11, 9, 620);
await mp.screenshot({ path: `${SHOT}/09-mobile-village.png` });
await go(mp, 42, 22, 700);
await mp.screenshot({ path: `${SHOT}/10-mobile-plaza.png` });

console.log(errors.length ? `콘솔 오류 ${errors.length}건` : '콘솔 오류 없음');
await browser.close();
