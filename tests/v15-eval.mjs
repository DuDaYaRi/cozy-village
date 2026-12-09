// v15 돌길 후보 비교 캡처 — 집 앞·좁은 세로 길·농장 길목 + 바닥만 확대
// 사용: SHOT=/workspace/downloads/cozy-village-cozy-tone-v3/candidates/b sh tests/run-local.sh tests/v15-eval.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-cozy-tone-v3/candidates/_eval';
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 12000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(900);

async function go(gx, gy, minute = 640) {
  await page.evaluate(async ([x, y, m]) => {
    const g = window.__game;
    await g.setClock(m);
    g.teleportTile(x, y);
    await g.refresh();
    document.getElementById('toast').hidden = true;
    document.getElementById('dialogue').hidden = true;
  }, [gx, gy, minute]);
  await page.waitForTimeout(650);
}

async function tileShot(name, tx, ty, tw = 6, th = 4) {
  const cam = await page.evaluate(() => ({ x: window.__game.cam.x, y: window.__game.cam.y, z: window.__game.zoom }));
  const scale = cam.z;
  const w = Math.round(tw * 16 * scale), h = Math.round(th * 16 * scale);
  const px = (tx + 0.5) * 16, py = (ty + 0.5) * 16;
  let x = Math.round((px - cam.x) * scale - w / 2);
  let y = Math.round((py - cam.y) * scale - h / 2);
  x = Math.max(0, Math.min(1280 - w, x));
  y = Math.max(0, Math.min(800 - h, y));
  await page.evaluate(() => { const p = window.__game.G.player; p.x = -999; p.y = -999; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOT}/${name}.png`, clip: { x, y, width: w, height: h } });
}

// 집 앞 돌길 (인게임)
await go(11, 9, 620);
await page.screenshot({ path: `${SHOT}/game-house-path.png` });

// 1칸 폭 세로 길
await go(7, 20, 640);
await page.screenshot({ path: `${SHOT}/game-narrow-lane.png` });

// 농장 길목
await go(6, 15, 660);
await page.screenshot({ path: `${SHOT}/game-farm-lane.png` });

// 바닥만 확대 (오브젝트·캐릭터 제거)
await page.evaluate(() => {
  document.getElementById('hud').style.opacity = '0';
  const g = window.__game;
  g.cfg.objects.length = 0;
  g.G.npcs.length = 0;
});
await go(11, 9, 620);
await tileShot('floor-house-path', 11, 8, 7, 3);
await tileShot('floor-house-path-vert', 7, 14, 4, 5);
await go(7, 20, 640);
await tileShot('floor-narrow-lane', 7, 20, 4, 6);
await go(43, 27, 700);
await tileShot('floor-plaza-path', 43, 27, 6, 4);

console.log(errors.length ? `콘솔 오류 ${errors.length}건` : '콘솔 오류 없음');
await browser.close();
