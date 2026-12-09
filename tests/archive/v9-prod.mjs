// 실서버 확인 — 배포된 art.js로 캐릭터 시트를 그려 봅니다 (DB·마을 데이터는 건드리지 않음)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/work/prod';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
const info = await page.evaluate(async () => {
  const ART = await import('/art.js?v=' + Date.now());
  const CH = await ART.buildChars();
  const W = ART.CHAR_W, H = ART.CHAR_H, S = 8;
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  const cvs = document.createElement('canvas');
  cvs.width = W * S * 4;
  cvs.height = H * S * 2;
  cvs.id = 'prod';
  const g = cvs.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#efeade';
  g.fillRect(0, 0, cvs.width, cvs.height);
  ['boy', 'girl'].forEach((who, r) => {
    ['down', 'up', 'left', 'right'].forEach((dir, i) => {
      g.drawImage(CH[who][dir][0], i * W * S, r * H * S, W * S, H * S);
    });
  });
  document.body.appendChild(cvs);
  return { w: W, h: H };
});
const el = await page.$('#prod');
await el.screenshot({ path: `${OUT}/prod-chars.png` });
console.log('prod sheet', JSON.stringify(info));
await browser.close();
