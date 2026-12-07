// 실서버 v5 확인 — 데모 마을에서 마당에 들어가 새 화면과 보행 시트가 뜨는지 봅니다(읽기 전용).
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';
const BASE = 'https://cozy-village.kim-eundong.workers.dev';
const OUT = '/workspace/downloads/cozy-village-v5';
const sess = JSON.parse(fs.readFileSync(new URL('./demo-session.json', import.meta.url))).a;
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript((s) => {
  localStorage.setItem('cozy-village-session', JSON.stringify({ v: s.v, p: s.p, t: s.t }));
}, sess);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
await page.waitForTimeout(2000);
if (await page.evaluate(() => !document.querySelector('#modal').hidden)) {
  await page.click('#modal .modal-close').catch(() => {});
  await page.waitForTimeout(400);
}
const ver = await page.evaluate(() => document.querySelector('meta[name="app-version"]').content);
const sheets = await page.evaluate(() => performance.getEntriesByType('resource')
  .filter((e) => /walk-(boy|girl)-/.test(e.name)).length);
await page.evaluate(() => window.__cozy.enterFarm(window.__cozy.state.me.id));
await page.waitForTimeout(1200);
const scene = await page.evaluate(() => window.__cozy.G.scene);
const toolbar = await page.isVisible('#farm-toolbar');
await page.screenshot({ path: `${OUT}/10-실서버-마당.png` });
console.log(JSON.stringify({ ver, sheets, scene, toolbar, errors: errors.slice(0, 3) }));
await browser.close();
