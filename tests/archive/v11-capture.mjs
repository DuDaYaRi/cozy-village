// v11 인게임 캡처 — 농장 전경 · 집/출하 상자 · 광장/분수/주민 · 작물 밭 · 캐릭터 라인업 · 모바일 가로 · 밤
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v6';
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
await page.waitForTimeout(700);

// 월드 에셋이 실제로 PNG 로 붙었는지 확인
const art = await page.evaluate(() => {
  const g = window.__game;
  const cv = g.artInfo ? g.artInfo() : null;
  const img = (s) => !!(s && (s.tagName === 'CANVAS' || s.tagName === 'IMG'));
  return {
    tiles: img(g.TILES.grass[0]) && img(g.TILES.path[0]) && g.TILES.grass.length,
    house: img(g.OBJS.houseRed), tree: img(g.OBJS.tree), fountain: img(g.OBJS.fountain),
    crop: !!g.CROP_ART.turnip, icon: !!g.ICONS.hoe,
  };
}).catch(() => null);
console.log('art', JSON.stringify(art));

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

// ── 01 농장 전경 ──
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(660);
  await g.act('grant', { item: 'seed-turnip', qty: 8 });
  await g.act('grant', { item: 'seed-strawberry', qty: 8 });
  for (const [gx, gy] of [[16, 17], [17, 17], [18, 17], [16, 18], [17, 18], [18, 18], [16, 19], [17, 19]]) {
    await g.act('clear', { gx, gy });
    await g.act('till', { gx, gy });
  }
  for (const [gx, gy] of [[16, 17], [17, 17], [18, 17], [16, 18], [17, 18], [18, 18]]) {
    await g.act('plant', { gx, gy, seed: 'seed-turnip' });
  }
  for (const [gx, gy] of [[16, 19], [17, 19]]) {
    await g.act('plant', { gx, gy, seed: 'seed-strawberry' });
  }
  await g.act('growall');
  await g.act('water', { gx: 18, gy: 18 });
  g.teleportTile(14, 21);
  g.face('right');
  g.G.hideTarget = true;
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${SHOT}/01-farm-overview.png` });

// ── 02 작물 밭 — 네 작물을 한 줄에 ──
await page.evaluate(async () => {
  const g = window.__game;
  const rows = [['turnip', 21], ['potato', 22], ['strawberry', 23], ['corn', 24]];
  for (const [crop, gy] of rows) {
    for (let gx = 18; gx <= 21; gx++) {
      await g.act('clear', { gx, gy });
      await g.act('till', { gx, gy });
      await g.act('plant', { gx, gy, seed: `seed-${crop}` });
    }
  }
  await g.act('growall');
  await g.act('water', { gx: 20, gy: 25 });
  g.teleportTile(20, 26);
  g.face('up');
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOT}/04-crops.png` });

// ── 03 집 · 출하 상자 ──
await page.evaluate(() => {
  const g = window.__game;
  g.teleportTile(10, 9);
  g.face('up');
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${SHOT}/02-houses-bin.png` });

// ── 04 광장 · 분수 · 주민 ──
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(780);
  const dal = g.npcs.find((n) => n.id === 'dal');
  if (dal) { dal.x = 41 * 16 + 8; dal.y = 22 * 16 + 12; dal.tx = dal.x; dal.ty = dal.y; dal.dir = 'down'; }
  g.teleportTile(44, 24);
  g.face('up');
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${SHOT}/03-plaza-fountain.png` });

// ── 05 캐릭터 라인업 (유준·지은·달이·모모·보리) ──
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(760);
  const px = 20 * 16 + 8, py = 18 * 16 + 12;
  g.teleportTile(20, 18);
  g.face('down');
  g.G.poseLock = true;
  g.G.hideTarget = true;
  g.G.player.moving = false;
  const peer = {
    id: 'peer1', character: 'girl', x: px + 36, y: py, rx: px + 36, ry: py,
    dir: 'down', moving: false, online: true, scene: 'world',
  };
  g.G.peers.set('peer1', peer);
  const spots = [['dal', px - 72], ['momo', px + 72], ['bori', px + 108]];
  for (const [id, x] of spots) {
    const n = g.npcs.find((v) => v.id === id);
    if (!n) continue;
    n.x = x; n.y = py; n.tx = x; n.ty = py; n.dir = 'down'; n.moving = false; n.anim = 0;
  }
  g.G.cam.init = false;
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${SHOT}/05-char-lineup.png` });

// 라인업 확대 컷
const box = await page.evaluate(() => {
  const g = window.__game;
  const cv = document.getElementById('game');
  const zoom = g.zoom, dpr = cv.width / window.innerWidth;
  return {
    x: (g.G.player.x - 80 - g.cam.x) * zoom * dpr,
    y: (g.G.player.y - 60 - g.cam.y) * zoom * dpr,
    w: 224 * zoom * dpr,
    h: 62 * zoom * dpr,
  };
});
await page.screenshot({
  path: `${SHOT}/05b-char-lineup-strip.png`,
  clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h },
});
await page.evaluate(() => { window.__game.unpose(); window.__game.G.peers.clear(); });

// ── 06 저녁 · 밤 조명 ──
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(1320);
  g.teleportTile(44, 24);
  g.face('up');
});
await page.waitForTimeout(1200);
await page.screenshot({ path: `${SHOT}/06-evening-plaza.png` });

// ── 08 강 · 나무 다리 ──
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(900);
  g.teleportTile(50, 22);
  g.face('right');
});
await page.waitForTimeout(1100);
await page.screenshot({ path: `${SHOT}/08-river-bridge.png` });

// ── 07 모바일 가로 ──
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
await pm.waitForTimeout(900);
await pm.evaluate(async () => {
  const g = window.__game;
  await g.setClock(700);
  g.teleportTile(18, 22);
  g.face('up');
  g.setTool('seeds');
});
await pm.waitForTimeout(800);
await pm.screenshot({ path: `${SHOT}/07-mobile-landscape.png` });

console.log('errors', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
