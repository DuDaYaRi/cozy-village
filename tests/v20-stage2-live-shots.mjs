// v20 2단계 실서버 검수 캡처 — 구조물 뒤 반투명 · 하루 자원 재생(묘목/산딸기) · 상점 돌/나무 · 휴식 · 첫날 목표 HUD · 지도 위쪽 여백
// 사용: BASE=https://cozy-village.kim-eundong.workers.dev OUT=/workspace/downloads/cozy-village-v20-stage2 node tests/v20-stage2-live-shots.mjs
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v20-stage2';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const info = {};

async function enter(browser, { name, viewport, mobile }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  const errors = [], bad = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 25000 });
  await sleep(900);
  return { ctx, page, errors, bad };
}
const at = (page, gx, gy) => page.evaluate(([x, y]) => window.__game.teleportTile(x, y), [gx, gy]);
const occl = (page) => page.evaluate(() => window.__game.occl());

// 실제 침대에서 자서 하루를 넘깁니다(실서버에는 debug 라우트가 없음).
async function endDay(page) {
  return page.evaluate(async () => {
    const gz = window.__game;
    gz.joinHouse(gz.state.me.slot);
    await new Promise((r) => setTimeout(r, 250));
    await gz.sleep();
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 250));
      const m = document.querySelector('#morning');
      if (m && !m.hidden) { document.querySelector('#morning-ok')?.click(); break; }
    }
    await new Promise((r) => setTimeout(r, 700));
    return { day: gz.state.day, obstacles: gz.state.obstacles.length };
  });
}

const browser = await chromium.launch({ args: ['--no-sandbox'] });

// ── 데스크톱 ────────────────────────────────────────────
const { ctx, page, errors, bad } = await enter(browser, { name: '이단계검수', viewport: { width: 1440, height: 860 } });
info.desktop = { errors, bad };
info.village = await page.evaluate(() => window.__game.state.village.code);

// ① 첫날 목표 HUD
await sleep(500);
info.goals = await page.evaluate(() => window.__game.goals);
await page.screenshot({ path: `${OUT}/pc-01-first-day-goals.png` });

// ② 집 뒤 — 집이 비침
await at(page, 7, 7);
await sleep(600);
info.houseBehind = await occl(page);
await page.screenshot({ path: `${OUT}/pc-02-behind-house.png` });
await at(page, 7, 10);
await sleep(600);
info.houseFront = await occl(page);
await page.screenshot({ path: `${OUT}/pc-03-house-front.png` });

// ③ 상점 돌·나무
await page.evaluate(() => { window.__game.scene('village'); });
await sleep(300);
await at(page, 15, 15);
await sleep(500);
await page.evaluate(() => window.__game.openShop('goods'));
await sleep(400);
await page.screenshot({ path: `${OUT}/pc-04-shop-stone-wood.png` });
await page.evaluate(() => { document.getElementById('modal').hidden = true; });

// ④ 회관 문 앞 — 지붕이 화면 위로 잘리지 않음
await at(page, 19, 9);
await sleep(1100);
info.hallCam = await page.evaluate(() => {
  const cam = window.__game.cam;
  const box = window.__game.occlBoxes.find((b) => b.key === 'obj:hall:17:4');
  return { camY: cam.y, look: window.__game.camLook, roof: box ? box.t : null };
});
await page.screenshot({ path: `${OUT}/pc-05-hall-roof-margin.png` });

// ⑤ 회관 뒤 — 회관이 비침
await at(page, 19, 3);
await sleep(600);
info.hallBehind = await occl(page);
await page.screenshot({ path: `${OUT}/pc-06-behind-hall.png` });

// ⑥ 분수·벤치 휴식 (기력을 먼저 조금 써서 최대가 아니게)
await page.evaluate(() => { window.__game.scene('farm'); });
await sleep(300);
info.till = await page.evaluate(async () => {
  const gz = window.__game;
  const cfg = gz.cfg;
  const used = new Set(gz.state.obstacles.map((o) => o.gx + ',' + o.gy));
  const plots = new Set(gz.state.plots.map((p) => p.gx + ',' + p.gy));
  let spot = null;
  for (let gy = cfg.farm.y1; gy <= cfg.farm.y2 && !spot; gy++) {
    for (let gx = cfg.farm.x1; gx <= cfg.farm.x2; gx++) {
      const c = cfg.ground[gy][gx];
      if ('. ,;'.includes(c) && !used.has(gx + ',' + gy) && !plots.has(gx + ',' + gy)) { spot = { gx, gy }; break; }
    }
  }
  if (!spot) return null;
  gz.teleportTile(spot.gx, spot.gy + 1);
  gz.face('up');
  await new Promise((r) => setTimeout(r, 250));
  const res = await gz.act('till', { gx: spot.gx, gy: spot.gy, dir: 'up' });
  return { spot, ok: res ? res.ok : false, stamina: gz.state.me.stamina };
});
await sleep(600);
await page.evaluate(() => { window.__game.scene('village'); });
await sleep(300);
const bench = await page.evaluate(() => {
  const o = window.__game.cfg.maps.village.objects.find((x) => x.type === 'bench');
  return { x: o.x, y: o.y };
});
await at(page, bench.x, bench.y + 1);
await sleep(400);
await page.evaluate(() => window.__game.interact());
await sleep(700);
info.restToast = await page.evaluate(() => {
  const t = document.getElementById('toast');
  return { hidden: t.hidden, text: t.textContent };
});
info.staminaAfterRest = await page.evaluate(() => window.__game.state.me.stamina);
await page.screenshot({ path: `${OUT}/pc-07-bench-rest.png` });

// ⑦ 하루 넘겨 새 자원(묘목·산딸기) 확인
info.day2 = await endDay(page);
info.resources = await page.evaluate(() => {
  const o = window.__game.state.obstacles;
  const count = (k) => o.filter((x) => x.kind === k).length;
  return { stone: count('stone'), sapling: count('sapling'), berry: count('berry'), branch: count('branch'), weed: count('weed') };
});
const spots = await page.evaluate(() => {
  const o = window.__game.state.obstacles;
  const s = o.find((x) => x.kind === 'sapling');
  const b = o.find((x) => x.kind === 'berry');
  return { sapling: s ? { x: s.gx, y: s.gy } : null, berry: b ? { x: b.gx, y: b.gy } : null };
});
if (spots.berry) {
  await page.evaluate(() => { window.__game.scene('farm'); });
  await sleep(300);
  await at(page, spots.berry.x, spots.berry.y + 1);
  await sleep(600);
  await page.screenshot({ path: `${OUT}/pc-08-berry-bush.png` });
}
if (spots.sapling) {
  await at(page, spots.sapling.x, spots.sapling.y + 1);
  await sleep(600);
  await page.screenshot({ path: `${OUT}/pc-09-sapling.png` });
}
// ⑧ 나무 뒤 — 장애물 나무도 비침
const tree = await page.evaluate(() => {
  const o = window.__game.state.obstacles.find((x) => x.kind === 'tree' && x.gy > 12 && x.gy < 30);
  return o ? { x: o.gx, y: o.gy } : null;
});
if (tree) {
  await at(page, tree.x, tree.y - 1);
  await sleep(600);
  info.treeBehind = await occl(page);
  await page.screenshot({ path: `${OUT}/pc-10-behind-tree.png` });
  await at(page, tree.x, tree.y + 1);
  await sleep(500);
  info.treeFront = await occl(page);
}

// ⑨ 지도 맨 위 — 집 지붕 여백
await at(page, 7, 9);
await sleep(1000);
info.farmTopCam = await page.evaluate(() => {
  const cam = window.__game.cam;
  const box = window.__game.occlBoxes.find((b) => b.key === 'obj:house:5:3');
  return { camY: cam.y, look: window.__game.camLook, roof: box ? box.t : null };
});
await page.screenshot({ path: `${OUT}/pc-11-farm-house-roof.png` });

info.desktopErrors = errors.slice(0, 6);
info.desktopBad = bad.slice(0, 6);
await ctx.close();

// ── 모바일 가로 ─────────────────────────────────────────
const m = await enter(browser, { name: '이단계모바일', viewport: { width: 844, height: 390 }, mobile: true });
await sleep(600);
await m.page.screenshot({ path: `${OUT}/mo-01-goals-farm.png` });
info.mobileGoals = await m.page.evaluate(() => window.__game.goals);
await at(m.page, 7, 7);
await sleep(600);
info.mobileHouseBehind = await occl(m.page);
await m.page.screenshot({ path: `${OUT}/mo-02-behind-house.png` });
await m.page.evaluate(() => { window.__game.scene('village'); });
await sleep(300);
await at(m.page, 19, 9);
await sleep(1200);
await m.page.screenshot({ path: `${OUT}/mo-03-hall-roof.png` });
info.mobileErrors = m.errors.slice(0, 6);
info.mobileBad = m.bad.slice(0, 6);
await m.ctx.close();

await browser.close();
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(info, null, 2));
console.log(JSON.stringify(info, null, 2));
