// v5 최종 스크린샷 — 마당 전경·농사·닭장·걷기 연속 컷·모바일
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = '/workspace/downloads/cozy-village-v5';
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

const api = (page, type, payload = {}) => page.evaluate(async ([type, payload]) => {
  const s = JSON.parse(localStorage.getItem('cozy-village-session'));
  const r = await fetch('/api/action', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...s, type, payload }),
  });
  return r.json();
}, [type, payload]);
const tp = (page, x, y, dir) => page.evaluate(([x, y, dir]) => {
  const G = window.__cozy.G;
  G.pos.x = x; G.pos.y = y;
  G.walk.lx = x; G.walk.ly = y;
  if (dir) G.dir = dir;
  G.tapTarget = null; G.tapMarker = null;
}, [x, y, dir]);

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('#name-input', '유준');
await page.click('#enter-btn');
await page.waitForSelector('#hud:not([hidden])');
await page.waitForTimeout(1100);
await page.evaluate(async () => {
  const s = JSON.parse(localStorage.getItem('cozy-village-session'));
  await fetch('/api/action', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...s, type: 'grant', payload: { coins: 4000 } }),
  });
  await window.__cozy.refresh();
});
await page.waitForTimeout(600);
await page.evaluate(() => window.__cozy.enterFarm(window.__cozy.state.me.id));
await page.waitForTimeout(500);

// ── 마당 꾸미기: 닭장·창고·울타리·화단·벤치·등불·닭 3마리
await api(page, 'buy', { item: 'b-coop' });
await api(page, 'build', { item: 'b-coop', x: 1040, y: 690 });
await api(page, 'buy', { item: 'b-shed' });
await api(page, 'build', { item: 'b-shed', x: 1130, y: 470 });
for (const [item, x, y, rot] of [
  ['o-fence', 536, 906, 0], ['o-fence', 656, 906, 0], ['o-fence', 776, 906, 0],
  ['o-bench', 380, 700, 0], ['o-planter', 300, 640, 0], ['o-lamp', 462, 760, 0],
  ['o-hay', 980, 900, 0], ['o-trough', 1180, 940, 0],
]) {
  await api(page, 'buy', { item });
  await api(page, 'prop', { item, x, y, rot });
}
await api(page, 'buy', { item: 'feed' });
for (let i = 0; i < 3; i++) await api(page, 'adopt', { kind: 'hen' });
await page.evaluate(() => window.__cozy.refresh());
await page.waitForTimeout(700);

// ── 밭: 여러 칸 갈고 단계별 작물 심기
const layout = [
  [0, 0, 'seed-c-turnip'], [1, 0, 'seed-c-strawberry'], [2, 0, 'seed-c-potato'], [3, 0, 'seed-c-sunflower'],
  [0, 1, 'seed-c-pumpkin'], [1, 1, 'seed-c-corn'], [2, 1, 'seed-c-turnip'], [3, 1, 'seed-c-strawberry'],
  [0, 2, 'seed-c-turnip'], [1, 2, 'seed-c-potato'], [2, 2, 'seed-c-pumpkin'], [3, 2, 'seed-c-corn'],
  [0, 3, 'seed-c-strawberry'], [1, 3, 'seed-c-sunflower'], [2, 3, 'seed-c-turnip'], [3, 3, 'seed-c-potato'],
];
for (const [gx, gy] of layout) await api(page, 'till', { gx, gy });
for (const [gx, gy, seed] of layout) {
  await api(page, 'grantseed', { seed, n: 1 });
  await api(page, 'farmplant', { gx, gy, seed });
}
for (const [gx, gy] of layout) await api(page, 'farmwater', { gx, gy });
await api(page, 'endday');
for (const [gx, gy] of layout.slice(0, 6)) await api(page, 'farmwater', { gx, gy });
await api(page, 'endday');
// 일부러 자란 것과 자라는 것을 섞습니다
await api(page, 'endday');
for (const a of (await page.evaluate(() => window.__cozy.farmData(window.__cozy.state.me.id).animals))) {
  await api(page, 'pet', { id: a.id });
  await api(page, 'feed', { id: a.id });
}
await api(page, 'endday');
// 새로 심은 칸도 하나 (단계 차이를 보여 줍니다)
await api(page, 'till', { gx: 5, gy: 2 });
await api(page, 'grantseed', { seed: 'seed-c-corn', n: 1 });
await api(page, 'farmplant', { gx: 5, gy: 2, seed: 'seed-c-corn' });
await page.evaluate(() => window.__cozy.refresh());
await page.waitForTimeout(1200);

// 1. 마당 전경 — 집·밭·닭장이 한눈에 보이도록 조금 물러나서
await page.evaluate(() => { const G = window.__cozy.G; G.baseZoom = 1.12; G.zoom = 1.12; });
await tp(page, 690, 690, 'up');
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/1-마당-전경.png` });
await page.evaluate(() => { const G = window.__cozy.G; G.baseZoom = 1.8461538461538463; G.zoom = G.baseZoom; });

// 2. 괭이로 밭 갈기 (도구 막대 포함)
await page.evaluate(() => window.__cozy.selectTool('hoe'));
await tp(page, 700, 770, 'up');
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/2-괭이로-밭갈기.png` });

// 3. 자란 농사
await page.evaluate(() => window.__cozy.selectTool('hand'));
await tp(page, 700, 770, 'up');
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/3-자란-농사.png` });

// 4. 닭장·닭·달걀 — 달걀이 보이는 자리로
const egg = await page.evaluate(() => {
  const a = window.__cozy.farmData(window.__cozy.state.me.id).animals.find((x) => x.egg);
  return a ? a.egg : null;
});
console.log('eggs', JSON.stringify(egg), JSON.stringify(await page.evaluate(() => window.__cozy.farmData(window.__cozy.state.me.id).animals.map((a) => a.egg))));
if (egg) await tp(page, egg.x - 104, egg.y + 62, 'up');
else await tp(page, 1000, 780, 'up');
await page.waitForTimeout(1400);
await page.screenshot({ path: `${OUT}/4-닭장과-닭.png` });

// 5. 꾸미기 모드 (울타리·화단)
await page.evaluate(() => window.__cozy.enterFarmDecor('prop'));
await page.waitForTimeout(500);
await page.locator('#farm-build-tray .tray-item').first().click();
await page.waitForTimeout(400);
const s = await page.evaluate(() => {
  const G = window.__cozy.G;
  return { x: (560 - G.cam.x) * G.zoom + innerWidth / 2, y: (800 - G.cam.y) * G.zoom + innerHeight / 2 };
});
await page.mouse.move(s.x, s.y);
await page.waitForTimeout(400);
await page.screenshot({ path: `${OUT}/5-마당-꾸미기.png` });
await page.evaluate(() => window.__cozy.closeFarmDecor());
await page.waitForTimeout(300);

// 6. 걷기 연속 컷 — 실제 게임 화면에서 4프레임
await page.evaluate(() => { window.__cozy.selectTool('hand'); window.__cozy.G.walk.phase = 0; });
await tp(page, 420, 880, 'right');
await page.keyboard.down('ArrowRight');
for (let i = 0; i < 4; i++) {
  await page.evaluate((ph) => { window.__cozy.G.walk.phase = ph; }, i * Math.PI / 2);
  await page.waitForTimeout(160);
  const p = await page.evaluate(() => {
    const G = window.__cozy.G;
    return { x: (G.pos.x - G.cam.x) * G.zoom + innerWidth / 2, y: (G.pos.y - G.cam.y) * G.zoom + innerHeight / 2 };
  });
  await page.screenshot({
    path: `${OUT}/walk-frame-${i}.png`,
    clip: { x: Math.max(0, p.x - 170), y: Math.max(0, p.y - 210), width: 340, height: 300 },
  });
}
await page.keyboard.up('ArrowRight');
await page.waitForTimeout(300);

// 7. 친구 농장 방문
const code = await page.evaluate(() => window.__cozy.state.village.code);
const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page2 = await ctx2.newPage();
await page2.goto(BASE, { waitUntil: 'networkidle' });
await page2.click('.tab[data-tab="join"]');
await page2.fill('#code-input', code);
await page2.fill('#name-input', '지우');
await page2.click('#enter-btn');
await page2.waitForSelector('#hud:not([hidden])');
await page2.waitForTimeout(1200);
const ownerId = await page.evaluate(() => window.__cozy.state.me.id);
await page2.evaluate((id) => window.__cozy.enterFarm(id), ownerId);
await page2.waitForTimeout(900);
await tp(page2, 830, 806, 'left');
await page2.waitForTimeout(900);
await page2.screenshot({ path: `${OUT}/6b-친구농장.png` });
await tp(page, 520, 810, 'right');
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/6-친구와-함께.png` });
await ctx2.close();

// 8. 모바일
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const mp = await mctx.newPage();
await mp.goto(BASE, { waitUntil: 'networkidle' });
const sess = await page.evaluate(() => localStorage.getItem('cozy-village-session'));
await mp.evaluate((s) => localStorage.setItem('cozy-village-session', s), sess);
await mp.reload({ waitUntil: 'networkidle' });
await mp.waitForSelector('#hud:not([hidden])');
await mp.waitForTimeout(1300);
await mp.evaluate((id) => window.__cozy.enterFarm(id), ownerId);
await mp.waitForTimeout(900);
await tp(mp, 780, 770, 'up');
await mp.waitForTimeout(900);
await mp.screenshot({ path: `${OUT}/7-모바일-마당.png` });

console.log('errors', errors);
await browser.close();
