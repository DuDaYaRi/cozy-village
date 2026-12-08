// v9 캐릭터 4방향 시트 (투명 배경) + 레퍼런스 비교용 원본 픽셀 덤프
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v4';
const SCALE = Number(process.env.SCALE || 10);
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });

await page.evaluate(async ({ scale }) => {
  const ART = await import('/art.js?v=' + Date.now());
  window.__CH = await ART.buildChars();
  window.__W = ART.CHAR_W;
  window.__H = ART.CHAR_H;
  document.body.innerHTML = '';
  document.body.style.margin = '0';
  document.body.style.background = '#efeade';
  const W = window.__W, H = window.__H;
  for (const who of ['boy', 'girl', 'dal', 'momo', 'bori']) {
    const cvs = document.createElement('canvas');
    cvs.width = W * scale * 4;
    cvs.height = H * scale;
    cvs.id = 'sheet-' + who;
    const g = cvs.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#efeade';
    g.fillRect(0, 0, cvs.width, cvs.height);
    ['down', 'up', 'left', 'right'].forEach((dir, i) => {
      g.drawImage(window.__CH[who][dir][0], i * W * scale, 0, W * scale, H * scale);
    });
    document.body.appendChild(cvs);
  }
  // 4프레임 보행
  for (const who of ['boy', 'girl']) {
    const cvs = document.createElement('canvas');
    cvs.width = W * scale * 4;
    cvs.height = H * scale * 4;
    cvs.id = 'walk-' + who;
    const g = cvs.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#efeade';
    g.fillRect(0, 0, cvs.width, cvs.height);
    ['down', 'left', 'up', 'right'].forEach((dir, r) => {
      for (let f = 0; f < 4; f++) {
        g.drawImage(window.__CH[who][dir][f], f * W * scale, r * H * scale, W * scale, H * scale);
      }
    });
    document.body.appendChild(cvs);
  }
}, { scale: SCALE });

for (const who of ['boy', 'girl', 'dal', 'momo', 'bori']) {
  await page.evaluate((id) => {
    for (const c of document.querySelectorAll('canvas')) c.style.display = c.id === id ? 'block' : 'none';
    for (const c of document.querySelectorAll('canvas')) c.style.position = 'fixed', c.style.left = '0', c.style.top = '0';
  }, 'sheet-' + who);
  const el = await page.$('#sheet-' + who);
  await el.screenshot({ path: `${SHOT}/sheet-${who}.png` });
  console.log('saved sheet', who);
}
for (const who of ['boy', 'girl']) {
  await page.evaluate((id) => {
    for (const c of document.querySelectorAll('canvas')) c.style.display = c.id === id ? 'block' : 'none';
  }, 'walk-' + who);
  const el = await page.$('#walk-' + who);
  await el.screenshot({ path: `${SHOT}/walk-anim-${who}.png` });
  console.log('saved walk', who);
}

// 원본 1:1 픽셀 덤프 (비교 이미지 조립용)
const raw = await page.evaluate(() => {
  const out = {};
  for (const who of ['boy', 'girl', 'dal', 'momo', 'bori']) {
    const c = document.createElement('canvas');
    c.width = window.__W * 4; c.height = window.__H;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    ['down', 'up', 'left', 'right'].forEach((dir, i) => g.drawImage(window.__CH[who][dir][0], i * window.__W, 0));
    out[who] = c.toDataURL();
  }
  return out;
});
for (const [who, url] of Object.entries(raw)) {
  fs.writeFileSync(`${SHOT}/raw-${who}.png`, Buffer.from(url.split(',')[1], 'base64'));
}

// 빈 칸(구멍) 검사 — 실루엣 안쪽에 투명 칸이 남아 있으면 알려 줍니다
const holes = await page.evaluate(() => {
  const bad = [];
  const W = window.__W, H = window.__H;
  for (const who of ['boy', 'girl', 'dal', 'momo', 'bori']) {
    for (const dir of ['down', 'up', 'left', 'right']) {
      for (let f = 0; f < 4; f++) {
        const c = window.__CH[who][dir][f];
        const g = c.getContext('2d');
        const d = g.getImageData(0, 0, W, H).data;
        const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 10;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          if (on(x, y)) continue;
          if (on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1)) bad.push(`${who}/${dir}/${f}@${x},${y}`);
        }
      }
    }
  }
  return bad;
});
console.log('holes', holes.length, holes.slice(0, 10));
await browser.close();
