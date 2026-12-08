// v8 집 문 앞 — 문 높이와 캐릭터 키 비교
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v3';
fs.mkdirSync(SHOT, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(500);

const info = await page.evaluate(() => {
  const g = window.__game;
  const house = g.cfg.objects.find((o) => o.type === 'house');
  const gx = house.x + 2, gy = house.y + house.h;
  g.teleportTile(gx, gy);
  g.face('up');
  g.G.cam.init = false;
  return { house, gx, gy };
});
console.log('house', JSON.stringify(info));
await page.waitForTimeout(700);
const box = await page.evaluate(({ gx, gy }) => {
  const g = window.__game;
  const cv = document.getElementById('game');
  const zoom = g.zoom, dpr = cv.width / window.innerWidth;
  return {
    x: (gx * 16 - 40 - g.cam.x) * zoom * dpr,
    y: (gy * 16 - 96 - g.cam.y) * zoom * dpr,
    w: 120 * zoom * dpr,
    h: 130 * zoom * dpr,
  };
}, info);
await page.screenshot({
  path: `${SHOT}/04-door-height.png`,
  clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h },
});
console.log('saved');
await browser.close();
