// compare-with-ref.png — 레퍼런스 원본과 v9 4방향 시트를 같은 픽셀 크기(30칸×10px)로 나란히
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const OUT = process.env.OUT || '/workspace/downloads/cozy-village-pixel-v4';
const S = Number(process.env.SCALE || 10);
const b64 = (p, mime = 'image/jpeg') => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;

const boyRef = b64('/workspace/attachments/2026-12-08/IMG_2424-af91fb6ca8154b678a00dd87f63bf200.jpg');
const girlRef = b64('/workspace/attachments/2026-12-08/IMG_2425-368db2d7d65445158e08c7b31d0b7c33.jpg');
const rawBoy = b64(`${OUT}/raw-boy.png`, 'image/png');
const rawGirl = b64(`${OUT}/raw-girl.png`, 'image/png');

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin:0; background:#f3efe6; font-family:-apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif; color:#3a3226 }
  .row { display:flex; align-items:center; gap:14px; padding:10px 16px; }
  .lbl { width:220px; font-size:15px; line-height:1.35 }
  .lbl b { display:block; font-size:16px; margin-bottom:3px }
  .lbl span { font-size:12px; color:#8a7f6c }
  canvas { image-rendering: pixelated; border:1px solid #d8cfbc; }
  .ref { border:1px solid #c9bfa9; }
</style></head><body>
<div id="root"></div>
<script>
const S=${S}, H=30*S, W=16*S;
const IMG = { boy: '${boyRef}', girl: '${girlRef}', rawBoy: '${rawBoy}', rawGirl: '${rawGirl}' };
const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
function cell(img, sx, sw, dh) {
  const c = document.createElement('canvas');
  c.width = Math.round(sw * dh / img.height); c.height = dh;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(img, sx, 0, sw, img.height, 0, 0, c.width, dh);
  return c;
}
async function run() {
  const [boy, girl, rawBoy, rawGirl] = await Promise.all(['boy','girl','rawBoy','rawGirl'].map(k => load(IMG[k])));
  const rows = [
    ['유준 · 레퍼런스', 'IMG_2424 — 숏컷 · 흰 티/자켓 · 슬림 팬츠', [[boy, 77, 64], [boy, 197, 69]]],
    ['유준 · v9 (16×30)', '정면 · 후면 · 좌 · 우(좌 반전)', 'boy'],
    ['지은 · 레퍼런스', 'IMG_2425 — 중단발 · 큰 눈 · 입 없음', [[girl, 40, 78], [girl, 400, 78]]],
    ['지은 · v9 (16×30)', '정면 · 후면 · 좌 · 우(좌 반전)', 'girl'],
  ];
  const root = document.getElementById('root');
  for (const [title, sub, items] of rows) {
    const row = document.createElement('div'); row.className = 'row';
    const lbl = document.createElement('div'); lbl.className = 'lbl';
    lbl.innerHTML = '<b>' + title + '</b><span>' + sub + '</span>';
    row.appendChild(lbl);
    if (typeof items === 'string') {
      const raw = items === 'boy' ? rawBoy : rawGirl;
      const dirs = ['정면', '후면', '좌', '우'];
      for (let i = 0; i < 4; i++) {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
        g.drawImage(raw, i * 16, 0, 16, 30, 0, 0, W, H);
        const wrap = document.createElement('div');
        wrap.style.textAlign = 'center';
        wrap.innerHTML = '<div style="font-size:12px;color:#8a7f6c;margin-bottom:2px">' + dirs[i] + '</div><canvas class="ref" width="' + W + '" height="' + H + '"></canvas>';
        wrap.querySelector('canvas').getContext('2d').drawImage(c, 0, 0);
        row.appendChild(wrap);
      }
    } else {
      for (const [img, sx, sw] of items) row.appendChild(cell(img, sx, sw, H));
    }
    root.appendChild(row);
  }
  document.title = 'ready';
}
run();
</script></body></html>`;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 })).newPage();
await page.setContent(html, { waitUntil: 'load' });
await page.waitForFunction(() => document.title === 'ready');
await page.waitForTimeout(200);
await page.screenshot({ path: `${OUT}/compare-with-ref.png`, fullPage: true });
console.log('saved compare-with-ref.png');
await browser.close();
