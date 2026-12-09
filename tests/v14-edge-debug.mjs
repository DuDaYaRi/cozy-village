// 경계 합성 타일을 크게 그려 확인합니다 (개발용)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 12000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(600);

const tiles = JSON.parse(process.env.TILES || '[[38,26]]');
await page.evaluate((list) => {
  const cv = document.createElement('canvas');
  cv.width = 400 * list.length; cv.height = 400;
  cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#666';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;
  list.forEach(([x, y], i) => {
    const t = window.__game.__edge(x, y);
    g.drawImage(t, 0, 0, t.width, t.height, i * 400, 0, 400, 400);
    g.strokeStyle = '#f0f'; g.lineWidth = 1; g.strokeRect(i * 400 + 0.5, 0.5, 399, 399);
  })
}, tiles);
await page.waitForTimeout(300);
const clip = { x: 0, y: 0, width: 400 * tiles.length, height: 400 };
await page.screenshot({ path: process.env.OUT || '/workspace/downloads/cozy-village-cozy-tone-v2/edge-debug.png', clip });
console.log('ok');
await browser.close();
