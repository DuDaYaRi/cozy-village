// v14 실서버 확인 — 배포된 화면의 버전·바닥 시트(v14) 로드·경계 렌더를 확인하고 캡처합니다.
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-cozy-tone-v2/prod';
const SESS = process.env.SESS || '/workspace/prod-sess.json';
fs.mkdirSync(OUT, { recursive: true });

const health = await (await fetch(`${BASE}/health`)).json();
console.log('health', JSON.stringify(health));

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage();
const errors = [];
const assetCalls = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
page.on('request', (r) => { if (/assets\/world\/ground\//.test(r.url())) assetCalls.push(r.url()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
const sess = fs.existsSync(SESS) ? fs.readFileSync(SESS, 'utf8').trim() : null;
if (sess) {
  await page.evaluate((s) => localStorage.setItem('cozy-v6-session', s), sess);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#hud:not([hidden])', { timeout: 15000 });
  await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 15000 });
  await page.waitForTimeout(1500);
}

async function go(gx, gy, minute) {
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

const info = await page.evaluate(() => ({
  version: document.querySelector('meta[name="app-version"]')?.content,
  village: window.__game.state?.village?.code,
  edgeFn: typeof window.__game.__edge === 'function',
}));

await go(11, 9, 620);
await page.screenshot({ path: `${OUT}/prod-house-path.png` });
await go(42, 20, 720);
await page.screenshot({ path: `${OUT}/prod-plaza.png` });

const groundV14 = assetCalls.filter((u) => /v=v14/.test(u)).length;
console.log('info', JSON.stringify({ ...info, groundV14, groundTotal: assetCalls.length }));

const bad = [];
if (health.version !== 'v14-cozy') bad.push('health ' + health.version);
if (info.version !== '14.0.0') bad.push('app-version ' + info.version);
if (!info.edgeFn) bad.push('edgeFn');
if (!groundV14) bad.push('ground assets not v14');
if (errors.length) bad.push('console: ' + errors[0]);
console.log(bad.length ? `FAILED ${bad.join(', ')}` : 'prod ok');
if (bad.length) process.exitCode = 1;
await browser.close();
