// v11 실서버 확인 — 배포된 art.js 가 월드 PNG · 캐릭터 시트를 실제로 불러오는지 (마을 데이터는 건드리지 않음)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-pixel-v11/prod';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 700 } })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });

const info = await page.evaluate(async () => {
  const ART = await import('/art.js?v=' + Date.now());
  const TILES = await ART.buildTiles();
  const OBJS = await ART.buildObjects();
  const ICONS = await ART.buildIcons();
  const CH = await ART.buildChars();
  const size = (spr) => (spr && spr.tagName === 'IMG') ? `${spr.naturalWidth}` : (spr ? `${spr.width}` : 'none');
  const check = {
    grass: TILES.grass.length,
    grassSize: size(TILES.grass[0]),
    path: TILES.path.length,
    house: size(OBJS.houseRed),
    tree: size(OBJS.tree),
    fountain: size(OBJS.fountain),
    icon: size(ICONS.hoe),
    chars: ['boy', 'girl', 'dal', 'momo', 'bori'].filter((k) => CH[k] && CH[k].down && CH[k].down[0]).length,
  };
  // 실제로 픽셀이 그려졌는지 — 타일 하나를 샘플링
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 16;
  const g = cv.getContext('2d');
  let ink = 0;
  try {
    g.drawImage(TILES.grass[0], 0, 0);
    const d = g.getImageData(0, 0, 16, 16).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) ink++;
  } catch (e) { ink = -1; }
  check.tileInk = ink;
  return check;
});

console.log('prod assets', JSON.stringify(info));
const bad = [];
if (info.grass < 5) bad.push('grass');
if (info.path < 4) bad.push('path');
if (info.house !== '96') bad.push('house ' + info.house);
if (info.tree !== '46') bad.push('tree ' + info.tree);
if (info.fountain !== '48') bad.push('fountain ' + info.fountain);
if (info.chars !== 5) bad.push('chars');
if (info.tileInk !== 256) bad.push('tileInk ' + info.tileInk);
await page.screenshot({ path: `${OUT}/prod-entry.png` });
console.log(bad.length ? `FAILED ${bad.join(', ')}` : 'prod ok');
if (bad.length) process.exitCode = 1;
await browser.close();
