// 보행 4프레임 연속 컷 + 각자 집/출하 상자 + 모바일 화면 캡처
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v1';
fs.mkdirSync(SHOT, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(600);

const code = await page.evaluate(() => window.__game.state.village.code);
// 두 번째 집(지은)도 상태에 등장하게
const joined = await page.evaluate(async (villageCode) => {
  const res = await fetch('/api/village/join', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: villageCode, name: '지은', character: 'girl', shirt: 'peach' }),
  });
  const data = await res.json();
  await window.__game.refresh();
  return data;
}, code);
console.log('join', joined.ok, joined.playerId);

// 밭 준비
await page.evaluate(async () => {
  const g = window.__game;
  await g.act('grant', { item: 'seed-turnip', qty: 10 });
  const tiles = [[16, 18], [17, 18], [18, 18], [16, 19], [17, 19], [18, 19]];
  for (const [gx, gy] of tiles) {
    await g.act('clear', { gx, gy });
    await g.act('till', { gx, gy });
    await g.act('plant', { gx, gy, seed: 'seed-turnip' });
  }
  await g.act('growall');
  await g.act('water', { gx: 16, gy: 18 });
  g.teleportTile(15, 20);
  g.face('right');
});
await page.waitForTimeout(900);

// 보행 4프레임
for (let f = 0; f < 4; f++) {
  await page.evaluate((frame) => window.__game.pose('right', frame), f);
  await page.waitForTimeout(120);
  await page.screenshot({ path: `${SHOT}/walkpose-${f}.png` });
}
await page.evaluate(() => window.__game.unpose());

// 각자 집 두 채 + 출하 상자
await page.evaluate(() => {
  const g = window.__game;
  g.teleportTile(10, 10);
  g.face('up');
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOT}/04-houses-bin.png` });

// 마을 광장 — 모모가 다리에서 광장으로 걸어오는 순간
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(779);
  g.teleportTile(42, 21);
});
await page.waitForTimeout(400);
await page.waitForFunction(() => {
  const n = window.__game.npcs.find((x) => x.id === 'momo');
  return n.moving && n.x < 48 * 16 && n.x > 42 * 16;
}, null, { timeout: 20000 }).catch(() => {});
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOT}/05-village-npc.png` });

// 모바일 — 같은 마을의 지은으로 접속
const cm = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
await cm.addInitScript((sess) => {
  localStorage.setItem('cozy-v6-session', JSON.stringify(sess));
}, { v: code, p: joined.playerId, t: joined.token });
const pm = await cm.newPage();
pm.on('pageerror', (e) => { errors.push(e.message); console.log('MOBILE PAGEERROR', e.message); });
await pm.goto(BASE, { waitUntil: 'networkidle' });
await pm.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await pm.waitForFunction(() => window.__game && window.__game.state);
await pm.waitForTimeout(600);
await pm.evaluate(() => {
  const g = window.__game;
  g.G.peers.clear();
  g.teleportTile(18, 22);
  g.face('up');
  g.setTool('seeds');
  g.pose('up', 1);
});
await pm.waitForTimeout(700);
await pm.screenshot({ path: `${SHOT}/06-mobile.png` });

console.log('errors', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
