// v12 실서버 확인 — 배포된 화면에서 도구/스킬 상태·액션 시트·도구 강화 탭이 실제로 뜨는지 (마을 데이터는 건드리지 않음)
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-pixel-v7/prod';
const SESS = process.env.SESS || '/workspace/prod-sess.json';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
const sess = fs.existsSync(SESS) ? fs.readFileSync(SESS, 'utf8').trim() : null;
if (sess) {
  await page.evaluate((s) => localStorage.setItem('cozy-v6-session', s), sess);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
  await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 15000 });
  await page.waitForTimeout(1500);
}

const info = await page.evaluate(() => {
  const g = window.__game;
  const st = g.state;
  const act = g.chars.boy && g.chars.boy.action;
  return {
    version: document.querySelector('meta[name="app-version"]')?.content,
    village: st?.village?.code,
    tools: st?.me?.tools,
    farming: st?.me?.farming,
    staminaCost: st?.me?.staminaCost,
    actionSheet: !!act && act.down?.length === 3,
    actionFrames: act ? [act.down.length, act.up.length, act.left.length, act.right.length] : null,
    farmChip: document.getElementById('farm-chip')?.textContent.replace(/\s+/g, ' ').trim(),
    toolLevels: Object.keys(g.cfg.toolLevels || {}),
  };
});
console.log('prod state', JSON.stringify(info));

await page.evaluate(() => window.__game.openShopTab('tools'));
await page.waitForTimeout(600);
const shop = await page.evaluate(() => ({
  tabs: [...document.querySelectorAll('.shop-tabs button')].map((b) => b.textContent.trim()),
  rows: [...document.querySelectorAll('#modal-body .tool-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 70)),
}));
console.log('prod shop', JSON.stringify(shop));
await page.screenshot({ path: `${OUT}/prod-shop-tools.png` });
await page.evaluate(() => document.querySelector('#modal [data-close]')?.click());
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/prod-game.png` });

const bad = [];
if (info.version !== '12.0.0') bad.push('app-version ' + info.version);
if (!info.tools || typeof info.tools.hoe !== 'number') bad.push('tools');
if (!info.farming) bad.push('farming');
if (!info.actionSheet) bad.push('actionSheet');
if (!info.farmChip || !/Lv\./.test(info.farmChip)) bad.push('farmChip');
if (shop.tabs.length !== 2) bad.push('shopTabs');
if (errors.length) bad.push('console: ' + errors[0]);
console.log(bad.length ? `FAILED ${bad.join(', ')}` : 'prod ok');
if (bad.length) process.exitCode = 1;
await browser.close();
