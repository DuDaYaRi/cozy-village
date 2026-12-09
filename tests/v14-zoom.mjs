// 경계 확대 확인용 — 지정한 월드 타일을 화면 가운데로 잘라 저장합니다 (개발용)
// 사용: SHOT=/workspace/downloads/cozy-village-cozy-tone-v2/zoom sh tests/run-local.sh tests/v14-zoom.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-cozy-tone-v2/zoom';
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 12000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(800);
await page.evaluate(() => {
  document.getElementById('toast').hidden = true;
  document.getElementById('hud').style.opacity = '0';
  document.getElementById('hud').style.pointerEvents = 'none';
  document.getElementById('mobile-pad').hidden = true;
});

async function go(gx, gy, minute = 660) {
  await page.evaluate(async ([x, y, m]) => {
    const g = window.__game;
    await g.setClock(m);
    g.teleportTile(x, y);
    await g.refresh();
    document.getElementById('toast').hidden = true;
    document.getElementById('dialogue').hidden = true;
  }, [gx, gy, minute]);
  await page.waitForTimeout(700);
}

// (tx, ty) 타일을 중심으로 tw×th 타일만큼 잘라 저장
async function tileShot(name, tx, ty, tw = 6, th = 4) {
  const cam = await page.evaluate(() => ({ x: window.__game.cam.x, y: window.__game.cam.y, z: window.__game.zoom }));
  const scale = cam.z;   // Playwright clip 은 CSS 픽셀 단위(결과 PNG 는 DPR 배율)
  const w = Math.round(tw * 16 * scale), h = Math.round(th * 16 * scale);
  const px = (tx + 0.5) * 16, py = (ty + 0.5) * 16;
  let x = Math.round((px - cam.x) * scale - w / 2);
  let y = Math.round((py - cam.y) * scale - h / 2);
  x = Math.max(0, Math.min(1280 - w, x));
  y = Math.max(0, Math.min(800 - h, y));
  await page.evaluate(() => { const p = window.__game.G.player; p.x = -999; p.y = -999; });
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${SHOT}/${name}.png`, clip: { x, y, width: w, height: h } });
}

// 오브젝트·캐릭터를 걷어내고 바닥만 봅니다 (경계 확인용)
await page.evaluate(() => {
  const g = window.__game;
  g.cfg.objects.length = 0;
  g.G.npcs.length = 0;
});

await go(11, 9, 620);
await tileShot('a-house-path-top', 11, 8, 7, 3);
await tileShot('b-house-path-vert', 7, 14, 5, 5);

await go(22, 32, 700);
await tileShot('c-main-road', 22, 33, 7, 4);

await go(41, 24, 700);
await tileShot('d-plaza-sw', 39, 26, 7, 4);
await tileShot('e-plaza-north', 44, 17, 7, 4);

await go(43, 28, 700);
await tileShot('f-plaza-path', 43, 27, 6, 4);

await go(15, 31, 700);
await tileShot('g-path-corner', 15, 33, 6, 4);

await go(52, 22, 760);
await tileShot('h-bridge', 52, 22, 7, 4);

console.log('done');
await browser.close();
