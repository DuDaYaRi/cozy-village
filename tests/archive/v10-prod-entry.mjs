// 실서버 입장 화면 확인 — 시트가 로드되고 미리보기가 그려지는지 (마을 생성은 하지 않음)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-pixel-v10/prod';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + m.text()); });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const prev = await page.evaluate(() => {
  const c = document.querySelector('.char-prev');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
  return { w: c.width, h: c.height, opaque: n };
});
await page.screenshot({ path: `${OUT}/prod-entry.png` });
console.log('preview', JSON.stringify(prev), 'errors', errs.length ? errs.slice(0, 3) : 'none');
await browser.close();
