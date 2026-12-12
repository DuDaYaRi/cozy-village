// v22 실서버 검수 캡처 — PC(1440×860)·모바일 가로(844×390)
// 사용: node tests/v22-live-shots.mjs [OUT_DIR]
// 실서버에 임시 마을을 하나 만들고, 넓어진 지도(52×58)와 광장→회관 직선 큰길을 확인한 뒤 정리 목록을 출력합니다.
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.LIVE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.argv[2] || '/workspace/downloads/cozy-village-v22-bigmap';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function openPage(viewport, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};

// ── PC ──────────────────────────────────────────────────
const pc = await openPage({ width: 1440, height: 860 });
await pc.page.fill('#name-input', '맵검수');
await pc.page.click('#enter-btn');
await pc.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
await sleep(1400);
const info = await G(pc.page, () => ({ code: window.__game.state.village.code, cfg: { w: window.__game.cfg.maps.village.w, h: window.__game.cfg.maps.village.h } }));
log(`마을 ${info.code} · 마을 지도 ${info.cfg.w}×${info.cfg.h}`);
check('실서버 마을 지도 52×58', info.cfg.w === 52 && info.cfg.h === 58, `${info.cfg.w}×${info.cfg.h}`);
await pc.page.screenshot({ path: `${OUT}/pc-01-farm-home.png` });

// 농장 동쪽 새 땅
await G(pc.page, () => window.__game.teleportTile(40, 26));
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-02-farm-east.png` });

// 마을 입구
await G(pc.page, () => window.__game.goScene('village', 3 * 16 + 8, 34 * 16 + 12, 'right'));
await sleep(1400);
const entryTile = await G(pc.page, () => window.__game.tileOfFeet());
check('마을 입구 (3,34) 큰길 위에 섬', entryTile.gx === 3 && entryTile.gy === 34, JSON.stringify(entryTile));
await pc.page.screenshot({ path: `${OUT}/pc-03-village-entry.png` });

// 광장
await G(pc.page, () => window.__game.goScene('village', 19 * 16 + 8, 22 * 16 + 12, 'up'));
await sleep(1200);
await pc.page.screenshot({ path: `${OUT}/pc-04-plaza.png` });

// 광장 → 회관 직선 큰길 (걸어서 올라가기)
await G(pc.page, () => { window.__game.teleportTile(19, 21); window.__game.face('up'); });
await sleep(500);
const t0 = Date.now();
await pc.page.keyboard.down('ArrowUp');
await pc.page.waitForFunction(() => window.__game.tileOfFeet().gy <= 10, null, { timeout: 8000 }).catch(() => {});
await pc.page.keyboard.up('ArrowUp');
const walkMs = Date.now() - t0;
const pos = await G(pc.page, () => window.__game.tileOfFeet());
check('광장(19,21)에서 회관 문 앞까지 한 줄로 올라감', pos.gx === 19 && pos.gy <= 10, `${JSON.stringify(pos)} · ${walkMs}ms`);
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-05-hall-street.png` });
await G(pc.page, () => { window.__game.teleportTile(19, 9); window.__game.face('up'); });
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-06-hall-front.png` });

// 잡화점(서쪽)
await G(pc.page, () => { window.__game.teleportTile(7, 24); window.__game.face('up'); });
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-07-shop.png` });

// 돌다리 · 강가
await G(pc.page, () => { window.__game.teleportTile(33, 22); window.__game.face('right'); });
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-08-bridge.png` });
await G(pc.page, () => { window.__game.teleportTile(30, 27); window.__game.face('right'); });
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-09-fishing.png` });
check('강가에서 물 칸을 찾음', !!(await G(pc.page, () => window.__game.waterAhead())));

// 광장 광각 (살짝 남쪽에서)
await G(pc.page, () => { window.__game.teleportTile(19, 26); window.__game.face('up'); });
await sleep(900);
await pc.page.screenshot({ path: `${OUT}/pc-10-plaza-wide.png` });

// 남쪽 들판 쉼터 · 농장 남쪽 새 땅
await G(pc.page, () => { window.__game.goScene('village', 19 * 16 + 8, 44 * 16 + 12, 'up'); });
await sleep(1300);
await pc.page.screenshot({ path: `${OUT}/pc-11-south-rest.png` });
await G(pc.page, () => { window.__game.goScene('farm', 40 * 16 + 8, 40 * 16 + 12, 'down'); });
await sleep(1300);
await pc.page.screenshot({ path: `${OUT}/pc-12-farm-south.png` });

// 농장 ↔ 마을 왕복
await G(pc.page, () => { window.__game.scene('village'); window.__game.teleportTile(2, 34); });
await pc.page.keyboard.down('ArrowLeft'); await sleep(900); await pc.page.keyboard.up('ArrowLeft');
await sleep(500);
check('마을 서쪽 끝 → 농장', (await G(pc.page, () => window.__game.G.scene)) === 'farm');

// ── 모바일 가로 ────────────────────────────────────────
const mo = await openPage({ width: 844, height: 390 }, { mobile: true });
await mo.page.click('.tab[data-tab="join"]');
await mo.page.fill('#code-input', info.code);
await mo.page.fill('#name-input', '지은');
await mo.page.click('#enter-btn');
await mo.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
await sleep(1400);
await mo.page.screenshot({ path: `${OUT}/mo-01-farm.png` });
await G(mo.page, () => window.__game.goScene('village', 19 * 16 + 8, 22 * 16 + 12, 'up'));
await sleep(1200);
await mo.page.screenshot({ path: `${OUT}/mo-02-plaza.png` });
await G(mo.page, () => { window.__game.teleportTile(19, 16); window.__game.face('up'); });
await sleep(1000);
await mo.page.screenshot({ path: `${OUT}/mo-03-hall-street.png` });
await G(mo.page, () => { window.__game.teleportTile(33, 22); window.__game.face('right'); });
await sleep(1000);
await mo.page.screenshot({ path: `${OUT}/mo-04-bridge.png` });

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await mo.ctx.close();
await pc.ctx.close();
await browser.close();
log(`\n${pass}/${pass + failN} 통과`);
log(`임시 마을 코드: ${info.code}`);
fs.writeFileSync(`${OUT}/temp-village.txt`, info.code + '\n');
process.exit(failN ? 1 : 0);
