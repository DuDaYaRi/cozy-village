// v20 1단계 실서버 검수 캡처 — PC 1440×860 · 아이폰 가로 844×390
// 사용: BASE=https://cozy-village.kim-eundong.workers.dev OUT=/workspace/downloads/cozy-village-v20-stage1 node tests/v20-live-shots.mjs
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v20-stage1';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const info = {};

async function enter(browser, { name, viewport, mobile }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  const errors = [], bad = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
  await sleep(900);
  return { ctx, page, errors, bad };
}

async function pcShots(browser) {
  const { page, errors, bad } = await enter(browser, { name: '검수', viewport: { width: 1440, height: 860 } });
  info.pc = await page.evaluate(() => {
    const g = window.__game;
    return { zoom: g.zoom, tiles: [+(innerWidth / (16 * g.zoom)).toFixed(1), +(innerHeight / (16 * g.zoom)).toFixed(1)], char: g.charSize };
  });
  await page.evaluate(() => window.__game.teleportTile(7, 10));
  await sleep(700);
  await page.screenshot({ path: `${OUT}/pc-01-farm-house.png` });

  await page.evaluate(() => { window.__game.scene('village'); window.__game.teleportTile(11, 22); });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/pc-02-village-plaza.png` });

  await page.evaluate(() => window.__game.teleportTile(14, 15));
  await sleep(700);
  await page.screenshot({ path: `${OUT}/pc-03-village-shop.png` });

  await page.evaluate(() => window.__game.teleportTile(19, 8));
  await sleep(700);
  await page.screenshot({ path: `${OUT}/pc-04-village-hall.png` });

  // 휠 도구 전환 + 커서 조준
  await page.evaluate(() => { window.__game.scene('farm'); window.__game.teleportTile(18, 20); });
  await sleep(600);
  await page.mouse.move(720, 500);
  const before = await page.evaluate(() => window.__game.G.tool);
  await page.mouse.wheel(0, 120);
  await sleep(200);
  info.wheel = { before, after: await page.evaluate(() => window.__game.G.tool) };
  info.hover = await page.evaluate(() => ({ ...window.__game.G.hover }));
  await page.screenshot({ path: `${OUT}/pc-05-wheel-tool-cursor.png` });

  // Ctrl+휠 줌 아웃
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 120);
  await page.keyboard.up('Control');
  await sleep(300);
  info.zoomAfterCtrl = await page.evaluate(() => window.__game.zoom);
  await page.screenshot({ path: `${OUT}/pc-06-zoom3.png` });
  info.pcErrors = errors.slice(0, 8);
  info.pcBad = bad.slice(0, 8);
  await page.context().close();
}

async function mobileShots(browser) {
  const { page, errors, bad } = await enter(browser, { name: '검수M', viewport: { width: 844, height: 390 }, mobile: true });
  info.mobile = await page.evaluate(() => ({ zoom: window.__game.zoom, tiles: [+(innerWidth / (16 * window.__game.zoom)).toFixed(1), +(innerHeight / (16 * window.__game.zoom)).toFixed(1)] }));
  await sleep(400);
  await page.screenshot({ path: `${OUT}/mo-01-farm.png` });
  await page.evaluate(() => { window.__game.scene('village'); window.__game.teleportTile(14, 15); });
  await sleep(700);
  await page.screenshot({ path: `${OUT}/mo-02-village.png` });
  info.mobileErrors = errors.slice(0, 8);
  info.mobileBad = bad.slice(0, 8);
  await page.context().close();
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });
await pcShots(browser);
await mobileShots(browser);
await browser.close();
console.log(JSON.stringify(info, null, 2));
