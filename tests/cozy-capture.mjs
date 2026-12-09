// 코지 톤 비주얼 확인용 캡처 — 마을 전경·농장·광장·다리·저녁·모바일 가로
// 사용: SHOT=/workspace/downloads/cozy-village-cozy-tone sh tests/run-local.sh tests/cozy-capture.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-cozy-tone';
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
  await page.waitForTimeout(700);
}

// ── 데스크톱 ─────────────────────────────────────────────
const page = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'desktop');
await page.evaluate(() => { document.getElementById('toast').hidden = true; });

await go(page, 11, 9, 600);
await page.screenshot({ path: `${SHOT}/01-village-houses.png` });

await go(page, 20, 15, 640);
await page.screenshot({ path: `${SHOT}/02-farm.png` });

await go(page, 41, 19, 700);
await page.screenshot({ path: `${SHOT}/03-plaza.png` });

await go(page, 44, 13, 720);
await page.screenshot({ path: `${SHOT}/04-shop.png` });

await go(page, 52, 21, 760, 'right');
await page.screenshot({ path: `${SHOT}/05-bridge.png` });

await go(page, 14, 8, 1290);
await page.screenshot({ path: `${SHOT}/06-evening.png` });

await go(page, 30, 22, 1400);
await page.screenshot({ path: `${SHOT}/07-night.png` });

// ── 모바일 가로 ──────────────────────────────────────────
const m = await newPage({
  viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
}, 'mobile');
await m.evaluate(() => { document.getElementById('toast').hidden = true; });
await go(m, 12, 10, 620);
await m.screenshot({ path: `${SHOT}/08-mobile-village.png` });
await go(m, 42, 20, 700);
await m.screenshot({ path: `${SHOT}/09-mobile-plaza.png` });

await browser.close();
console.log(errors.length ? `콘솔 오류 ${errors.length}건:\n${errors.join('\n')}` : '콘솔 오류 없음');
