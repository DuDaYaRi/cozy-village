// v23 검수 캡처 (로컬/실서버 공용) — 새로 채운 생활 공간 6곳
// 사용: BASE=http://127.0.0.1:8787 node tests/v23-shots.mjs [OUT_DIR]
//       LIVE=https://cozy-village.kim-eundong.workers.dev node tests/v23-shots.mjs [OUT_DIR]
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.LIVE || process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.argv[2] || '/workspace/downloads/cozy-village-v23';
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

async function shot(name, { scene = 'village', x, y, dir = 'down', clock = 1020, rod = false } = {}) {
  await pc.page.evaluate(async ([s, gx, gy, d, m, r]) => {
    const g = window.__game;
    g.G.player.dir = d;
    if (g.G.scene !== s) g.goScene(s, gx * 16 + 8, gy * 16 + 12, d);
    g.teleportTile(gx, gy);
    g.face(d);
    if (g.setTool && r) g.setTool('rod');
    await g.refresh();
    // 실서버는 상태를 새로 받을 때 서버 시계로 되돌리므로, 마지막에 시계를 고정합니다.
    await g.setClock(m);
    g.CLK.running = false; g.CLK.minuteAt = m;
  }, [scene, x, y, dir, clock, rod]);
  await sleep(800);
  await pc.page.screenshot({ path: `${OUT}/${name}.png` });
}

// ① 낚시 데크 (낮)
await shot('pc-01-deck', { x: 38, y: 29, dir: 'left', clock: 900 });
// ② 데크 끝에서 낚싯대 (낮)
await shot('pc-02-deck-rod', { x: 35, y: 28, dir: 'left', clock: 900, rod: true });
// ③ 남쪽 들판 모닥불 (낮)
await shot('pc-03-campfire', { x: 21, y: 52, dir: 'up', clock: 960 });
// ④ 남쪽 들판 모닥불 (저녁)
await shot('pc-04-campfire-evening', { x: 21, y: 52, dir: 'up', clock: 1230 });
// ⑤ 꽃밭·돗자리
await shot('pc-05-flower-picnic', { x: 12, y: 51, dir: 'left', clock: 960 });
// ⑥ 과수원
await shot('pc-06-orchard', { x: 41, y: 49, dir: 'up', clock: 960 });
// ⑥-2 과수원 진입로에서 바라보기
await shot('pc-06b-orchard-entry', { x: 41, y: 44, dir: 'down', clock: 960 });
// ⑦ 잡화점 짐마당
await shot('pc-07-yard', { x: 7, y: 30, dir: 'right', clock: 960 });
// ⑧ 동북 바람자리
await shot('pc-08-overlook', { x: 39, y: 4, dir: 'down', clock: 1000 });
// ⑧-2 바람자리 광장 안
await shot('pc-08b-overlook-plaza', { x: 37, y: 8, dir: 'up', clock: 1030 });
// ⑨ 저녁 데크 — 모모가 와 있는지
await shot('pc-09-deck-evening', { x: 38, y: 29, dir: 'left', clock: 1230 });
const momo = await pc.page.evaluate(async () => {
  const g = window.__game;
  // 실서버는 시계를 서버에서 다시 받아 오므로, 확인 직전에 맞추고 곧바로 마을 시계를 고정합니다.
  await g.setClock(1200);
  g.CLK.running = false;
  g.CLK.minuteAt = 1200;
  await new Promise((r) => setTimeout(r, 350));
  const n = g.npcs.find((x) => x.id === 'momo');
  return n ? { spot: n.spot, x: Math.round(n.x), y: Math.round(n.y), minute: Math.round(g.clockMinute()) } : null;
});
check('저녁에 모모가 낚시 데크로 이동', !!momo && momo.spot === 'deck', JSON.stringify(momo));

// 휴식 자리 판정 — 모닥불 앞
await pc.page.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(19, 51); g.face('up'); await g.setClock(1120); await g.refresh();
});
await sleep(400);
const restAt = await pc.page.evaluate(() => {
  const g = window.__game;
  const near = g.restSpotNear ? g.restSpotNear() : (g.restNear || null);
  return near ? { type: near.type, x: near.x, y: near.y } : null;
});
check('모닥불 앞에서 휴식 자리를 찾음', !!restAt && restAt.type === 'campfire', JSON.stringify(restAt));

// 꽃밭·돗자리 위를 걸어도 막히지 않는지
const walkOver = await pc.page.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(11, 50);
  const before = g.tileOfFeet();
  g.face('left');
  for (let i = 0; i < 22; i++) {
    const path = g.findPath(g.tileOfFeet().gx, g.tileOfFeet().gy, 8, 50);
    if (!path || !path.length) break;
    g.teleportTile(path[0].gx, path[0].gy);
  }
  return { before, after: g.tileOfFeet() };
});
check('돗자리 위로 걸어갈 수 있음', walkOver.after.gx <= 9, JSON.stringify(walkOver));

// ── 모바일 가로 ─────────────────────────────────────────
const mo = await open({ width: 844, height: 390 }, { mobile: true });
await mo.page.click('.tab[data-tab="join"]');
await mo.page.fill('#code-input', code);
await mo.page.fill('#name-input', '지은');
await mo.page.click('#enter-btn');
await mo.page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 30000 });
await sleep(1500);
async function mshot(name, { x, y, dir, clock = 1000 }) {
  await mo.page.evaluate(async ([gx, gy, d, m]) => {
    const g = window.__game;
    if (g.G.scene !== 'village') g.goScene('village', gx * 16 + 8, gy * 16 + 12, d);
    g.teleportTile(gx, gy); g.face(d);
    await g.refresh();
    await g.setClock(m);
    g.CLK.running = false; g.CLK.minuteAt = m;
  }, [x, y, dir, clock]);
  await sleep(800);
  await mo.page.screenshot({ path: `${OUT}/${name}.png` });
}
await mshot('mo-01-campfire', { x: 21, y: 52, dir: 'up' });
await mshot('mo-02-deck', { x: 38, y: 29, dir: 'left' });
await mshot('mo-03-orchard', { x: 41, y: 49, dir: 'up' });
await mshot('mo-04-deck-yard', { x: 39, y: 28, dir: 'left' });

// ── 모바일 세로(390×844) — 게임은 가로 모드만 지원해 '화면을 돌려 주세요' 안내가 뜹니다 ──
const po = await open({ width: 390, height: 844 }, { mobile: true });
await sleep(1200);
await po.page.screenshot({ path: `${OUT}/mo-portrait-00-rotate-hint.png` });
const hint = await po.page.evaluate(() => {
  const el = document.querySelector('#rotate-hint');
  return el ? !el.hidden && getComputedStyle(el).display !== 'none' : false;
});
check('모바일 세로에서는 가로로 돌리라는 안내', hint);

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await po.ctx.close();
await mo.ctx.close();
await pc.ctx.close();
await browser.close();
console.log(`마을 코드: ${code}`);
fs.writeFileSync(`${OUT}/temp-village.txt`, code + '\n');
console.log(`${pass}/${pass + fail} 통과`);
process.exit(fail ? 1 : 0);
