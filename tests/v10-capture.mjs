// v10 인게임 캡처 — 농장·문 비율·보행 4프레임·주민·모바일 가로
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v5';
fs.mkdirSync(SHOT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERROR', e.message); });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(600);

const code = await page.evaluate(() => window.__game.state.village.code);
const joined = await page.evaluate(async (villageCode) => {
  const res = await fetch('/api/village/join', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: villageCode, name: '지은', character: 'girl', shirt: 'peach' }),
  });
  const data = await res.json();
  await window.__game.refresh();
  return data;
}, code);
console.log('join', joined.ok);

// 농장 — 밭과 함께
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
  g.face('down');
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${SHOT}/01-farm.png` });

// 집 앞 — 문 비율
await page.evaluate(() => { const g = window.__game; g.teleportTile(10, 12); g.face('down'); });
await page.waitForTimeout(700);
await page.screenshot({ path: `${SHOT}/02-house-door.png` });

// 도구 휘두르기 — 손 위치 확인
await page.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(20, 22);
  g.face('down');
  g.setTool('hoe');
  g.useTool();
});
await page.waitForTimeout(120);
await page.screenshot({ path: `${SHOT}/03-tool-swing.png` });
await page.waitForTimeout(400);

// 우측·좌측 4프레임 보행
for (const dir of ['right', 'left', 'down', 'up']) {
  for (let f = 0; f < 4; f++) {
    await page.evaluate(({ d, fr }) => {
      const g = window.__game;
      g.teleportTile(20, 22);
      g.pose(d, fr);
    }, { d: dir, fr: f });
    await page.waitForTimeout(150);
    const box = await page.evaluate(() => {
      const g = window.__game;
      const cv = document.getElementById('game');
      const zoom = g.zoom, dpr = cv.width / window.innerWidth;
      const w = g.charSize.w * zoom * dpr, h = g.charSize.h * zoom * dpr;
      const x = (g.G.player.x - g.charSize.w / 2 - g.cam.x) * zoom * dpr;
      const y = (g.G.player.y - g.charSize.h - g.cam.y) * zoom * dpr;
      return { x, y, w, h, dpr };
    });
    const pad = 8 * box.dpr;
    await page.screenshot({
      path: `${SHOT}/walk-${dir}-${f}.png`,
      clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.w + pad * 2, height: box.h + pad * 2 },
    });
  }
}
await page.evaluate(() => window.__game.unpose());

// 마을 광장 — 주민과 나란히
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(779);
  const dal = g.npcs.find((n) => n.id === 'dal');
  g.teleportTile(Math.round(dal.x / 16) + 2, Math.round(dal.y / 16) + 1);
  g.face('left');
});
await page.waitForTimeout(1400);
await page.screenshot({ path: `${SHOT}/05-village-npc.png` });

// 주민 3명 — 한 명씩 바로 아래에 서서
const npcs = await page.evaluate(() => window.__game.npcs.map((n) => ({ id: n.id, gx: Math.round(n.x / 16), gy: Math.round(n.y / 16), x: n.x, y: n.y })));
console.log('npcs', JSON.stringify(npcs));
for (const n of npcs) {
  await page.evaluate(({ gx, gy, id }) => {
    const g = window.__game;
    g.teleportTile(gx, gy + 2);
    g.face('down');
    g.G.player.x = gx * 16 + 8;
    g.G.player.y = (gy + 2) * 16 + 12;
    const npc = g.npcs.find((x) => x.id === id);
    if (npc) { npc.dir = 'down'; npc.moving = false; npc.anim = 0; }
    g.G.cam.init = false;
  }, n);
  await page.waitForTimeout(350);
  const box = await page.evaluate((id) => {
    const g = window.__game;
    const n = g.npcs.find((x) => x.id === id);
    const cv = document.getElementById('game');
    const zoom = g.zoom, dpr = cv.width / window.innerWidth;
    const w = (g.charSize.w + 6) * zoom * dpr, h = (g.charSize.h + 6) * zoom * dpr;
    const x = (n.x - g.charSize.w / 2 - 3 - g.cam.x) * zoom * dpr;
    const y = (n.y - g.charSize.h - 3 - g.cam.y) * zoom * dpr;
    return { x, y, w, h };
  }, n.id);
  await page.screenshot({
    path: `${SHOT}/npc-${n.id}.png`,
    clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h },
  });
}

// 모바일 가로
const cm = await browser.newContext({
  viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
await cm.addInitScript((sess) => { localStorage.setItem('cozy-v6-session', JSON.stringify(sess)); },
  { v: code, p: joined.playerId, t: joined.token });
const pm = await cm.newPage();
pm.on('pageerror', (e) => { errors.push(e.message); console.log('MOBILE PAGEERROR', e.message); });
await pm.goto(BASE, { waitUntil: 'networkidle' });
await pm.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await pm.waitForFunction(() => window.__game && window.__game.state);
await pm.waitForTimeout(800);
await pm.evaluate(() => {
  const g = window.__game;
  g.teleportTile(18, 22);
  g.face('up');
  g.setTool('seeds');
});
await pm.waitForTimeout(700);
await pm.screenshot({ path: `${SHOT}/06-mobile-landscape.png` });

console.log('errors', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
