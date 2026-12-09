// v16 도구 사용 모션 캡처 — 인게임 4방향 스윙(유준·지은) + 모바일 가로
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const BASE = 'http://127.0.0.1:8787';
const OUT = '/workspace/downloads/cozy-village-tool-motion';
fs.mkdirSync(OUT, { recursive: true });

async function session({ who, viewport, mobile }) {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  if (who === 'girl') await page.click('.pick[data-char="girl"]');
  await page.fill('#name-input', who === 'girl' ? '지은' : '유준');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForFunction(() => window.__game && window.__game.state);
  await page.waitForTimeout(700);
  await page.evaluate(async () => {
    const g = window.__game;
    g.teleportTile(18, 24);
    g.face('down');
    await g.setClock(700);
    await g.refresh();
  });
  await page.waitForTimeout(400);
  return { browser, page };
}

async function cropShot(page, path, zoomPx) {
  const box = await page.evaluate(() => {
    const g = window.__game, z = g.zoom;
    const feetX = (g.G.player.x - g.cam.x) * z;
    const feetY = (g.G.player.y - g.cam.y) * z;
    return { x: Math.round(feetX - 27 * z), y: Math.round(feetY - 58 * z), width: Math.round(54 * z), height: Math.round(76 * z) };
  });
  await page.screenshot({ path, clip: box });
}

for (const who of ['boy', 'girl']) {
  const { browser, page } = await session({ who, viewport: { width: 1280, height: 800 } });
  for (const dir of ['down', 'up', 'left', 'right']) {
    for (const [i, prog] of [0.12, 0.5, 0.9].entries()) {
      await page.evaluate(([d, p]) => window.__game.setSwing('hoe', d, p, true), [dir, prog]);
      await page.waitForTimeout(140);
      await cropShot(page, `${OUT}/_tmp/${who}-${dir}-${i}.png`, 44);
    }
  }
  await page.evaluate(() => window.__game.clearSwing());
  await browser.close();
}

// 모바일 가로 — 실제 A 버튼 스윙 순간
{
  const { browser, page } = await session({ who: 'boy', viewport: { width: 844, height: 390 }, mobile: true });
  await page.evaluate(() => window.__game.setSwing('hoe', 'down', 0.5, true));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/mobile-swing.png` });
  await page.evaluate(() => window.__game.clearSwing());
  await browser.close();
}
console.log('shots done');
