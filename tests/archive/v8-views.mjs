// v8 캐릭터 4방향 시트 (투명 배경) — 레퍼런스와 나란히 비교용
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v3';
const SCALE = Number(process.env.SCALE || 10);
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(async ({ scale }) => {
  const ART = await import('/art.js?v=' + Date.now());
  const CH = await ART.buildChars();
  const W = ART.CHAR_W, H = ART.CHAR_H;
  document.body.style.margin = '0';
  document.body.style.background = 'transparent';
  for (const who of ['boy', 'girl']) {
    const cvs = document.createElement('canvas');
    cvs.width = W * scale * 4;
    cvs.height = H * scale;
    cvs.id = who;
    const g = cvs.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#f0ece2';
    g.fillRect(0, 0, cvs.width, cvs.height);
    ['down', 'up', 'left', 'right'].forEach((dir, i) => {
      g.drawImage(CH[who][dir][0], i * W * scale, 0, W * scale, H * scale);
    });
    cvs.style.position = 'fixed';
    cvs.style.top = '0';
    cvs.style.left = '0';
    cvs.style.zIndex = '9999';
    document.body.appendChild(cvs);
  }
}, { scale: SCALE });

for (const who of ['boy', 'girl']) {
  await page.evaluate((id) => {
    for (const other of ['boy', 'girl']) {
      document.getElementById(other).style.display = other === id ? 'block' : 'none';
    }
  }, who);
  const el = await page.$(`#${who}`);
  await el.screenshot({ path: `${SHOT}/strip-${who}.png` });
  console.log('saved', who);
}
await browser.close();
