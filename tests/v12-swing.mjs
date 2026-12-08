// v12 스윙 연출 빠른 확인용 캡처 — 4방향 × 3시점 + 무기별 모션
// 사용: SHOT=/workspace/tmp/v12/swing sh tests/run-local.sh tests/v12-swing.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/tmp/v12/swing';
fs.mkdirSync(SHOT, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(600);

// 농장 한가운데, 밭 몇 칸 미리 만들어 두기
await page.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(18, 24);
  g.face('down');
  await g.setClock(700);
  await g.refresh();
});
await page.waitForTimeout(500);

async function crop(name) {
  const box = await page.evaluate(() => {
    const g = window.__game;
    const zoom = g.zoom;
    return { x: Math.round(innerWidth / 2 - 80 * zoom), y: Math.round(innerHeight / 2 - 70 * zoom), width: Math.round(160 * zoom), height: Math.round(140 * zoom) };
  });
  await page.screenshot({ path: `${SHOT}/${name}.png`, clip: box });
  return `${SHOT}/${name}.png`;
}

const out = [];
for (const tool of ['hoe', 'water', 'axe', 'scythe', 'seeds', 'hand']) {
  for (const dir of ['down', 'up', 'left', 'right']) {
    for (const prog of [0.2, 0.52, 0.86]) {
      await page.evaluate(([t, d, p]) => window.__game.setSwing(t, d, p, true), [tool, dir, prog]);
      await page.waitForTimeout(80);
      out.push(await crop(`${tool}-${dir}-${Math.round(prog * 100)}`));
    }
  }
}
await page.evaluate(() => window.__game.clearSwing());
console.log('saved', out.length, 'crops to', SHOT);
await browser.close();
