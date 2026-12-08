// v10 캐릭터 라인업 — 유준·지은·주민 3명을 한 화면에 세워 눈으로 확인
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
await page.waitForTimeout(700);
await page.screenshot({ path: `${SHOT}/00-entry.png` });
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await page.waitForFunction(() => window.__game && window.__game.state);
await page.waitForTimeout(700);

const code = await page.evaluate(() => window.__game.state.village.code);
const joined = await page.evaluate(async (villageCode) => {
  const res = await fetch('/api/village/join', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: villageCode, name: '지은', character: 'girl', shirt: 'peach' }),
  });
  return res.json();
}, code);
console.log('join', joined.ok);

// 3명 주민 + 지은(가짜 피어)을 유준 옆에 세웁니다
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(760);
  const px = 20 * 16 + 8, py = 18 * 16 + 12;
  g.teleportTile(20, 18);
  g.face('down');
  g.G.poseLock = true;
  g.G.hideTarget = true;
  g.G.player.moving = false;
  const peer = { id: 'peer1', character: 'girl', x: px + 40, y: py, rx: px + 40, ry: py, dir: 'down', moving: false, online: true, scene: 'world' };
  g.G.peers.set('peer1', peer);
  const spots = [['dal', px - 44], ['momo', px + 84], ['bori', px + 128]];
  for (const [id, x] of spots) {
    const n = g.npcs.find((v) => v.id === id);
    if (!n) continue;
    n.x = x; n.y = py; n.dir = 'down'; n.moving = false; n.anim = 0; n.tx = x; n.ty = py;
  }
  g.G.cam.init = false;
});
await page.waitForTimeout(900);
await page.screenshot({ path: `${SHOT}/07-lineup.png` });

// 캐릭터 띠 — 화면에서 캐릭터 줄만 잘라 확대
const box = await page.evaluate(() => {
  const g = window.__game;
  const cv = document.getElementById('game');
  const zoom = g.zoom, dpr = cv.width / window.innerWidth;
  const w = 200 * zoom * dpr, h = 56 * zoom * dpr;
  const x = (g.G.player.x - 100 - g.cam.x) * zoom * dpr;
  const y = (g.G.player.y - 56 - g.cam.y) * zoom * dpr;
  return { x, y, w, h };
});
await page.screenshot({
  path: `${SHOT}/08-lineup-strip.png`,
  clip: { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h },
});

// 지은 단독 — 아래를 보고 서 있는 모습
await page.evaluate(() => {
  const g = window.__game;
  const p = g.G.peers.get('peer1');
  g.teleportTile(20, 18);
  g.G.player.x = p.x;
  g.G.player.y = p.y + 40;
  g.face('down');
});
await page.waitForTimeout(500);
await page.screenshot({ path: `${SHOT}/09-jieun-ingame.png` });

console.log('errors', errors.length ? errors.slice(0, 3) : 'none');
await browser.close();
