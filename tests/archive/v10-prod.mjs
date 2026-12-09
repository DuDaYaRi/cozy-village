// v10 실서버 확인 — 배포된 art.js + /assets/chars 시트가 실제로 로드되는지 (DB·마을 데이터는 건드리지 않음)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-pixel-v10/prod';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
const info = await page.evaluate(async () => {
  const ART = await import('/art.js?v=' + Date.now());
  const CH = await ART.buildChars();
  const failed = ['boy', 'girl', 'dal', 'momo', 'bori'].filter((k) => !CH[k] || !CH[k].down?.[0]);
  // 시트가 진짜 이미지인지 — 셀마다 불투명 픽셀이 있는지
  const solid = {};
  for (const k of ['boy', 'girl', 'dal', 'momo', 'bori']) {
    const cv = CH[k].down[0];
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    solid[k] = n;
  }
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
  return { w: W, h: H, failed, solid };
});
const el = await page.$('#prod');
await el.screenshot({ path: `${OUT}/prod-chars.png` });
console.log('prod sheet', JSON.stringify(info));
if (info.failed.length) { console.log('FAILED', info.failed); process.exitCode = 1; }
const empty = Object.entries(info.solid).filter(([, n]) => n < 100);
if (empty.length) { console.log('EMPTY', empty); process.exitCode = 1; }
await browser.close();
