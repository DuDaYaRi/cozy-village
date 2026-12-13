// v25.1 검수 캡처 — v24 주방 · v25 공동 목장/물길 정원/김은동 동행 + v23 구역 회귀 확인
// 사용: LIVE=https://cozy-village.kim-eundong.workers.dev node tests/v25-1-shots.mjs [OUT_DIR]
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.LIVE || process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.argv[2] || '/workspace/downloads/cozy-village-v25-1';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let pass = 0, fail = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};

const browser = await chromium.launch({ args: ['--no-sandbox'] });

async function open(viewport, { mobile = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

const pc = await open({ width: 1440, height: 860 });
await pc.page.fill('#name-input', '유준');
await pc.page.click('#enter-btn');
await pc.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 30000 });
await sleep(1500);
const code = await pc.page.evaluate(() => window.__game.state.village.code);
console.log(`마을 ${code}`);

// 실서버는 시계를 서버에서 다시 받아 오므로 refresh 뒤에 화면 시계만 고정합니다.
async function shot(page, name, { scene = 'farm', x, y, dir = 'down', clock = 1020 } = {}) {
  await page.evaluate(async ([s, gx, gy, d, m]) => {
    const g = window.__game;
    if (g.G.scene !== s) g.goScene(s, gx * 16 + 8, gy * 16 + 12, d);
    await g.refresh();            // 서버 상태(위치)를 먼저 받고
    g.teleportTile(gx, gy);       // 그다음에 화면 위치를 고정합니다.
    g.face(d);
    g.CLK.running = false; g.CLK.minuteAt = m;
    g.renderNow();
  }, [scene, x, y, dir, clock]);
  await sleep(1200);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}


// 김은동은 농장 안을 돌아다니므로, 지금 위치를 읽어 두 칸 아래에서 바라봅니다.
async function shotDog(page, name, clock = 900) {
  const at = await page.evaluate(async () => {
    const m = await import('/js/eundong.js');
    return { x: m.dog.x, y: m.dog.y };
  });
  const gx = Math.floor(at.x / 16), gy = Math.floor(at.y / 16) + 2;
  await page.evaluate(async ([x, y, m]) => {
    const g = window.__game;
    if (g.G.scene !== 'farm') g.goScene('farm', x * 16 + 8, y * 16 + 12, 'up');
    await g.refresh();
    g.teleportTile(x, y); g.face('up');
    g.CLK.running = false; g.CLK.minuteAt = m; g.renderNow();
  }, [gx, gy, clock]);
  await sleep(450);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  return { gx, gy };
}

async function closeModal(page) {
  await page.evaluate(() => { document.querySelector('#modal').hidden = true; });
  await sleep(200);
}

// ── PC ──────────────────────────────────────────────────
// ① 김은동 동행 (농장 — 강아지 지금 위치)
await shotDog(pc.page, 'pc-02-dog');

// ② 공동 목장 — 검수용 임시 마을에서 닭 축사를 짓고 입양해 실제 축사 그림을 확인합니다.
const pen = await pc.page.evaluate(async () => {
  const g = window.__game;
  const a = await g.act('ranch', { op: 'build', kind: 'hen' });
  const b = await g.act('ranch', { op: 'buy', kind: 'hen' });
  return { build: a.ok, buy: b.ok, coins: g.state.me.coins, ranch: g.state.ranch };
});
check('실서버에서 닭 축사 짓기·입양', pen.build && pen.buy, JSON.stringify(pen));
await shot(pc.page, 'pc-01-pen', { x: 43, y: 4, dir: 'down', clock: 900 });

// ③ 주방(요리) 탭
await pc.page.evaluate(() => window.__game.openBag());
await pc.page.click('[data-bag-tab="cook"]'); await sleep(350);
const cookCount = await pc.page.evaluate(() => document.querySelectorAll('[data-cook]').length);
check('요리 16종이 요리 탭에 있음', cookCount === 16, `${cookCount}개`);
check('요리 잠금 버튼에 "회관 N단계 필요" 표시',
  await pc.page.evaluate(() => [...document.querySelectorAll('[data-cook]')].some((b) => /회관 \d단계 필요/.test(b.textContent))));
await pc.page.screenshot({ path: `${OUT}/pc-03-kitchen.png` });

// ④ 공동 목장 탭
await pc.page.click('[data-bag-tab="items"]'); await sleep(200);
const ranchTab = await pc.page.$('[data-bag-tab="ranch"]');
check('가방에 공동 목장 탭이 있음', !!ranchTab);
if (ranchTab) { await ranchTab.click(); await sleep(400); }
const ranchTxt = await pc.page.evaluate(() => document.querySelector('#modal-body')?.textContent || '');
check('목장에 닭·젖소·양 3종', ['닭', '젖소', '양'].every((n) => ranchTxt.includes(n)));
check('목장에 축사 짓기 안내', ranchTxt.includes('축사 짓기') && ranchTxt.includes('하루에 한 번 먹이를 주면'));
await pc.page.screenshot({ path: `${OUT}/pc-04-ranch.png` });

// ⑤ 도감 (작물4 + 물고기8 + 절임4 + 요리16 = 32칸)
await pc.page.click('[data-bag-tab="dex"]'); await sleep(400);
const dexCells = await pc.page.evaluate(() => document.querySelectorAll('.dex').length);
const dexHead = await pc.page.evaluate(() => document.querySelector('.dex-count')?.textContent || '');
check('도감 32칸', dexCells === 32, `${dexCells}칸 · ${dexHead.trim()}`);
check('도감에 요리 묶음', await pc.page.evaluate(() => document.querySelector('#modal-body').textContent.includes('요리')));
await pc.page.screenshot({ path: `${OUT}/pc-05-dex.png` });
await closeModal(pc.page);

// ⑥ 물길 정원 (게시판 → 정원)
await pc.page.evaluate(() => window.__game.openBoard()); await sleep(400);
await pc.page.click('[data-garden]'); await sleep(500);
const gardenTxt = await pc.page.evaluate(() => document.querySelector('#modal-body')?.textContent || '');
const gardenCells = await pc.page.evaluate(() => document.querySelector('[data-grid]')?.children.length ?? -1);
check('물길 정원 판이 열림', gardenTxt.includes('물길 정원') && gardenCells === 9, `${gardenCells}칸`);
check('정원 안내 문구 반영', gardenTxt.includes('모든 칸으로 물이 흐르게 이어 주세요'));
await pc.page.screenshot({ path: `${OUT}/pc-06-garden.png` });
await closeModal(pc.page);

// ⑦ v23 구역 회귀 — 낚시 데크
await shot(pc.page, 'pc-07-deck', { scene: 'village', x: 38, y: 29, dir: 'left', clock: 900 });
const water = await pc.page.evaluate(() => {
  const g = window.__game;
  g.teleportTile(35, 28); g.face('left');
  return !!g.waterAhead();
});
check('낚시 데크에서 물을 봄(v23 회귀)', water);

// ⑧ v23 구역 회귀 — 모닥불 쉼터
await shot(pc.page, 'pc-08-campfire', { scene: 'village', x: 21, y: 52, dir: 'up', clock: 1230 });
const rest = await pc.page.evaluate(() => {
  const g = window.__game;
  g.teleportTile(19, 51); g.face('up');
  const n = g.restSpotNear();
  return n ? { type: n.type } : null;
});
check('모닥불 쉼터가 살아 있음(v23 회귀)', !!rest && rest.type === 'campfire', JSON.stringify(rest));

// ⑨ 회관 3단계(공동 주방) 효과 문구 — 지금 단계(1단계)만 보이므로 설정값으로 확인합니다.
check('회관 3단계 효과가 "만들기"로 표시',
  await pc.page.evaluate(() => window.__game.cfg.hallStages.find((s) => s.stage === 3)?.effect.includes('만들기')));
await pc.page.evaluate(() => window.__game.openHall()); await sleep(400);
await pc.page.screenshot({ path: `${OUT}/pc-09-hall.png` });
await closeModal(pc.page);

// ── 모바일 가로 (아이폰 14 Pro 가로) ─────────────────────
const mo = await open({ width: 844, height: 390 }, { mobile: true });
await mo.page.click('.tab[data-tab="join"]');
await mo.page.fill('#code-input', code);
await mo.page.fill('#name-input', '지은');
await mo.page.click('#enter-btn');
await mo.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 30000 });
await sleep(1500);

async function mshot(name, { scene = 'farm', x, y, dir = 'down', clock = 960 } = {}) {
  await mo.page.evaluate(async ([s, gx, gy, d, m]) => {
    const g = window.__game;
    if (g.G.scene !== s) g.goScene(s, gx * 16 + 8, gy * 16 + 12, d);
    await g.refresh();
    g.teleportTile(gx, gy); g.face(d);
    g.CLK.running = false; g.CLK.minuteAt = m;
    g.renderNow();
  }, [scene, x, y, dir, clock]);
  await sleep(1200);
  await mo.page.screenshot({ path: `${OUT}/${name}.png` });
}
await shotDog(mo.page, 'mo-02-dog');
await mshot('mo-01-pen', { x: 39, y: 8, dir: 'up' });

await mo.page.evaluate(() => window.__game.openBag());
await mo.page.click('[data-bag-tab="cook"]'); await sleep(400);
const moCook = await mo.page.evaluate(() => document.querySelectorAll('[data-cook]').length);
check('모바일: 요리 16종', moCook === 16, `${moCook}개`);
await mo.page.screenshot({ path: `${OUT}/mo-03-kitchen.png` });

await mo.page.click('[data-bag-tab="items"]'); await sleep(200);
const moRanch = await mo.page.$('[data-bag-tab="ranch"]');
if (moRanch) { await moRanch.click(); await sleep(400); }
await mo.page.screenshot({ path: `${OUT}/mo-04-ranch.png` });

await mo.page.click('[data-bag-tab="dex"]'); await sleep(400);
const moDex = await mo.page.evaluate(() => document.querySelectorAll('.dex').length);
check('모바일: 도감 32칸', moDex === 32, `${moDex}칸`);
await mo.page.screenshot({ path: `${OUT}/mo-05-dex.png` });

await mo.page.evaluate(() => { document.querySelector('#modal').hidden = true; });
await sleep(200);
await mo.page.evaluate(() => window.__game.openBoard()); await sleep(300);
await mo.page.click('[data-garden]'); await sleep(500);
const moGarden = await mo.page.evaluate(() => document.querySelector('#modal-body')?.innerText.includes('물길 정원'));
check('모바일: 물길 정원 열림', !!moGarden);
await mo.page.screenshot({ path: `${OUT}/mo-06-garden.png` });
await mo.page.evaluate(() => { document.querySelector('#modal').hidden = true; });

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await mo.ctx.close();
await pc.ctx.close();
await browser.close();
fs.writeFileSync(`${OUT}/temp-village.txt`, code + '\n');
console.log(`마을 코드: ${code}`);
console.log(`${pass}/${pass + fail} 통과`);
process.exit(fail ? 1 : 0);
