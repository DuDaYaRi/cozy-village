// 포근한 마을 v3 — 2단계(시간·농사·탐험·도감) E2E
// 사용: BASE=http://127.0.0.1:8787 node tests/v3-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || 'tests/shots/v3';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const BANDS = { dawn: 420, morning: 600, day: 800, evening: 1100, night: 1260, lateNight: 1500 };

async function newPlayer(label, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(`[${label}] ${t}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] PAGEERROR ${e.message}`));
  return { ctx, page, label };
}

const st = (page) => page.evaluate(() => window.__cozy.state);

async function createVillage(page, name = '유준') {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('.pick[data-char="boy"]');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await sleep(900);
  return st(page);
}

async function joinVillage(page, code, name) {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.click('.tab[data-tab="join"]');
  await page.fill('#code-input', code);
  await page.fill('#name-input', name);
  await page.click('.pick[data-char="girl"]');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await sleep(900);
  return st(page);
}

async function teleport(page, x, y, scene = 'village') {
  await page.evaluate(([x, y, s]) => {
    const G = window.__cozy.G;
    G.scene = s;
    G.pos.x = x; G.pos.y = y;
    G.tapTarget = null;
  }, [x, y, scene]);
  await sleep(260);
}

async function setClock(page, minute) {
  await page.evaluate(async (m) => {
    const s = JSON.parse(localStorage.getItem('cozy-village-session'));
    await fetch('/api/debug/clock', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...s, minute: m }),
    });
  }, minute);
  await sleep(3400);
}

async function closeModals(page) {
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate(() => !document.querySelector('#modal').hidden);
    if (!open) break;
    await page.evaluate(() => {
      const b = document.querySelector('#modal-body [data-close]');
      if (b) b.click();
    });
    await sleep(250);
  }
}

async function enterHome(page) {
  await page.evaluate(() => {
    const C = window.__cozy;
    const s = C.state;
    const h = s.houses.find((x) => x.id === s.me.houseId);
    C.enterHouse(h);
  });
  await sleep(500);
  await page.evaluate(() => { window.__cozy.G.pos.x = 214; window.__cozy.G.pos.y = 150; });
  await sleep(200);
}

async function plotPoint(page, plot = 0) {
  return page.evaluate((p) => {
    const r = window.__cozy.plotRect(window.__cozy.state.houses.find((h) => h.id === window.__cozy.state.me.houseId).slot, p);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 + 8, r };
  }, plot);
}

try {
  // ── 1. 마을과 시계 ─────────────────────────────
  console.log('\n[1] 마을 공용 시계');
  const A = await newPlayer('A');
  await A.page.goto(BASE, { waitUntil: 'networkidle' });
  const s0 = await createVillage(A.page, '유준');
  const code = s0.village.code;
  const clockA = await A.page.evaluate(() => window.__cozy.clock);
  check('HUD에 마을 시계가 보인다', await A.page.isVisible('#clock-pill'));
  const hudText = await A.page.locator('#clock-pill').innerText();
  check('시계가 "1일차 · 봄 · 오전 06:00" 형식으로 보인다',
    /1일차/.test(hudText) && /봄/.test(hudText) && /오전 0?6:/.test(hudText), hudText.replace(/\n/g, ' '));
  check('마을 시계는 새벽 06:00에서 시작한다', clockA.minute >= 360 && clockA.minute < 370, String(Math.round(clockA.minute)));
  await sleep(3200);
  const clockB = await A.page.evaluate(() => window.__cozy.clock);
  check('시계가 실제로 흐른다 (0.8초 = 1게임분)', clockB.minute - clockA.minute >= 3, `${Math.round(clockA.minute)} → ${Math.round(clockB.minute)}`);
  await A.page.screenshot({ path: `${OUT}/1-clock-morning.png` });

  // ── 2. 시간대 연출 ─────────────────────────────
  console.log('\n[2] 시간대(낮·저녁·밤) 연출');
  await setClock(A.page, 800);
  const dayBand = await A.page.evaluate(() => window.__cozy.clock);
  check('낮(12~17시)에는 낮 시간대로 바뀐다', dayBand.band === 'day', dayBand.band);
  await A.page.screenshot({ path: `${OUT}/2-day.png` });
  await setClock(A.page, 1080);
  const eveBand = await A.page.evaluate(() => window.__cozy.clock);
  check('저녁(17~20시)에는 저녁 시간대로 바뀐다', eveBand.band === 'evening', eveBand.band);
  await A.page.evaluate(() => { window.__cozy.G.pos.x = 900; window.__cozy.G.pos.y = 830; });
  await sleep(400);
  await A.page.screenshot({ path: `${OUT}/3-evening.png` });
  await setClock(A.page, 1260);
  const nightBand = await A.page.evaluate(() => window.__cozy.clock);
  check('밤(20시~)에는 밤 시간대가 된다', nightBand.band === 'night', nightBand.band);
  await A.page.screenshot({ path: `${OUT}/4-night.png` });
  await setClock(A.page, 1500);
  const lateBand = await A.page.evaluate(() => window.__cozy.clock);
  check('새벽 01시는 늦은 밤으로 표시된다', lateBand.band === 'lateNight', lateBand.band);

  // ── 3. 탐험 구역과 채집 ─────────────────────────
  console.log('\n[3] 탐험 · 채집');
  await setClock(A.page, 600);
  let stA = await st(A.page);
  check('바깥 구역까지 맵이 넓어졌다', (await A.page.evaluate(() => window.__cozy.G && document.querySelector('#game').width)) > 0 && stA.spawns.length >= 20, `spawns ${stA.spawns.length}`);
  check('하루 채집 자리에는 마을 밖 구역 것도 섞여 있다', stA.spawns.some((s) => s.zone === 'forest') && stA.spawns.some((s) => s.zone === 'shore') && stA.spawns.some((s) => s.zone === 'hill'));

  const forest = stA.spawns.find((s) => s.zone === 'forest');
  await setClock(A.page, BANDS[forest.bands[0]]);
  await teleport(A.page, forest.x, forest.y + 12);
  const zoneChip = await A.page.evaluate(() => ({ text: document.querySelector('#zone-chip').textContent, hidden: document.querySelector('#zone-chip').hidden }));
  check('서쪽 숲길에 들어가면 구역 이름이 보인다', !zoneChip.hidden && zoneChip.text === '서쪽 숲길', zoneChip.text);
  const beforeInv = (await st(A.page)).inventory;
  await A.page.keyboard.press('e');
  await sleep(800);
  stA = await st(A.page);
  check('숲길에서 채집물을 줍는다', (stA.inventory[forest.item] || 0) > (beforeInv[forest.item] || 0), `${forest.item} ${beforeInv[forest.item] || 0} → ${stA.inventory[forest.item] || 0}`);
  check('주운 것이 도감에 기록된다', stA.discovered.includes(forest.item), forest.item);
  await A.page.screenshot({ path: `${OUT}/5-forest.png` });

  // 오늘의 채집 배치는 무작위라, 꽃언덕 늦은 밤 자리가 나올 때까지 며칠 넘겨 확인합니다.
  let nightSpawn = stA.spawns.find((s) => s.bands.includes('lateNight') && s.zone === 'hill');
  for (let i = 0; i < 6 && !nightSpawn; i++) {
    await A.page.evaluate(async () => { await window.__cozy.action('endday'); });
    await sleep(700);
    stA = await st(A.page);
    nightSpawn = stA.spawns.find((s) => s.bands.includes('lateNight') && s.zone === 'hill');
  }
  check('동쪽 꽃언덕에는 늦은 밤에만 나는 것이 있다', !!nightSpawn, nightSpawn ? nightSpawn.item : '');
  if (nightSpawn) {
    await setClock(A.page, 1500);
    await teleport(A.page, nightSpawn.x, nightSpawn.y + 10);
    const zc = await A.page.evaluate(() => document.querySelector('#zone-chip').textContent);
    check('꽃언덕에 들어가면 구역 이름이 보인다', zc === '동쪽 꽃언덕', zc);
    await A.page.screenshot({ path: `${OUT}/6-hill-night.png` });
  }

  // ── 4. 텃밭 농사 ───────────────────────────────
  console.log('\n[4] 텃밭 농사');
  await setClock(A.page, 800);
  await A.page.evaluate(async () => {
    await window.__cozy.action('grantseed', { seed: 'seed-c-turnip', n: 3 });
  });
  const pt = await plotPoint(A.page, 0);
  await teleport(A.page, pt.x, pt.y);
  await A.page.keyboard.press('e');
  await A.page.waitForSelector('#modal:not([hidden])');
  const seedModal = await A.page.locator('#modal-body').innerText();
  check('빈 밭에서 씨앗 고르기가 열린다', /텃밭에 심기/.test(seedModal) && /순무 씨앗/.test(seedModal));
  await A.page.click('[data-plant="seed-c-turnip"]');
  await sleep(900);
  stA = await st(A.page);
  let crop = stA.crops.find((c) => c.player === stA.me.id && c.plot === 0);
  check('씨앗을 심으면 밭에 작물이 생긴다', !!crop && crop.item === 'c-turnip', crop ? crop.item : '');

  await teleport(A.page, pt.x, pt.y);
  await A.page.keyboard.press('e');
  await sleep(900);
  stA = await st(A.page);
  crop = stA.crops.find((c) => c.player === stA.me.id && c.plot === 0);
  check('물을 주면 밭이 촉촉해진다', crop && crop.watered === true);

  await A.page.screenshot({ path: `${OUT}/7-farm-watered.png` });

  const dayBefore = stA.day;
  await A.page.evaluate(async () => { await window.__cozy.action('endday'); });
  await sleep(900);
  stA = await st(A.page);
  crop = stA.crops.find((c) => c.player === stA.me.id && c.plot === 0);
  check('하루가 지나면 날짜가 넘어간다', stA.day === dayBefore + 1, `${dayBefore} → ${stA.day}`);
  check('물을 준 밭은 하루에 이틀만큼 자란다', crop && crop.growth === 2, `growth ${crop && crop.growth}`);

  await A.page.evaluate(async () => { await window.__cozy.action('endday'); });
  await sleep(900);
  stA = await st(A.page);
  crop = stA.crops.find((c) => c.player === stA.me.id && c.plot === 0);
  check('작물이 다 자라면 수확할 수 있다', crop && crop.ready === true, `growth ${crop && crop.growth}/${crop && crop.growDays}`);
  await teleport(A.page, pt.x, pt.y);
  await A.page.keyboard.press('e');
  await sleep(900);
  stA = await st(A.page);
  check('다 자란 작물을 거둔다', (stA.inventory['c-turnip'] || 0) >= 1, `c-turnip ${stA.inventory['c-turnip'] || 0}`);
  check('거둔 작물이 도감에 기록된다', stA.discovered.includes('c-turnip'));
  const emptyAfter = await st(A.page);
  check('거둔 밭은 다시 비어 있다', !emptyAfter.crops.some((c) => c.player === emptyAfter.me.id && c.plot === 0));

  // ── 5. 상점 일일 갱신 ───────────────────────────
  console.log('\n[5] 상점 일일 진열');
  await A.page.click('#shop-btn');
  await sleep(400);
  await A.page.click('[data-shoptab="daily"]');
  await sleep(300);
  const daily1 = await A.page.evaluate(() => {
    const els = [...document.querySelectorAll('#shop-pane .shop-item')];
    return els.map((e) => e.querySelector('b').textContent.trim());
  });
  check('가판대에 오늘의 진열 네 칸이 있다', daily1.length === 4, daily1.join(', '));
  check('오늘의 추천 표시가 하나 있다', (await A.page.locator('#shop-pane .hot').count()) === 1);
  const coinsBefore = (await st(A.page)).me.coins;
  const firstBuy = A.page.locator('#shop-pane [data-daily-buy]').first();
  const buyName = await firstBuy.evaluate((b) => b.closest('.shop-item').querySelector('b').textContent.trim());
  await firstBuy.click();
  await sleep(800);
  const afterBuy = await st(A.page);
  check('오늘의 진열에서 물건을 산다', afterBuy.me.coins < coinsBefore, `${coinsBefore} → ${afterBuy.me.coins} (${buyName})`);
  await closeModals(A.page);
  const shopSnapshot = (await st(A.page)).shop.slots.map((s) => s.item).join(',');
  await A.page.evaluate(async () => { await window.__cozy.action('endday'); });
  await sleep(1000);
  const shopNext = (await st(A.page)).shop.slots.map((s) => s.item).join(',');
  check('날이 바뀌면 진열이 새로 들어온다', shopNext !== shopSnapshot, `${shopSnapshot} → ${shopNext}`);

  // ── 6. 도감 ────────────────────────────────────
  console.log('\n[6] 마을 기록 노트(도감)');
  await A.page.click('#codex-btn');
  await sleep(500);
  const codex = await A.page.evaluate(() => ({
    open: !document.querySelector('#modal').hidden,
    pct: document.querySelector('.codex-total b')?.textContent || '',
    groups: [...document.querySelectorAll('.codex-group h3')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()),
    filled: document.querySelectorAll('.codex-item:not(.locked)').length,
    items: document.querySelectorAll('.codex-item').length,
  }));
  check('도감이 열리고 수집 현황 %가 보인다', codex.open && /%/.test(codex.pct), codex.pct);
  check('채집·텃밭·집 세 묶음을 보여 준다', codex.groups.length === 3, codex.groups.join(' | '));
  check('발견한 것이 채워지고 빈칸은 물음표로 남는다', codex.filled >= 2 && codex.filled < codex.items, `${codex.filled}/${codex.items}`);
  await A.page.screenshot({ path: `${OUT}/8-codex.png` });
  await closeModals(A.page);

  // ── 7. 둘 다 자면 아침 ──────────────────────────
  console.log('\n[7] 잠자리 · 꿈결 산책 · 둘 다 자면 아침');
  const B = await newPlayer('B');
  await joinVillage(B.page, code, '지우');
  await enterHome(A.page);
  await enterHome(B.page);
  await setClock(A.page, 1210);
  const dayBeforeSleep = (await st(A.page)).day;
  const sleepA = await A.page.evaluate(() => window.__cozy.sleepNow());
  check('친구가 깨어 있으면 먼저 잔 사람은 꿈결 산책이 된다', sleepA.mode === 'dream', JSON.stringify(sleepA));
  const dreamUi = await A.page.evaluate(() => ({
    dream: window.__cozy.G.dream,
    chip: !document.querySelector('#dream-chip').hidden,
    cls: document.documentElement.classList.contains('dreaming'),
  }));
  check('꿈결 산책 상태가 화면에 표시된다', dreamUi.dream && dreamUi.chip && dreamUi.cls);
  await A.page.screenshot({ path: `${OUT}/9-dream-walk.png` });

  const sleepB = await B.page.evaluate(() => window.__cozy.sleepNow());
  check('둘 다 자면 다음 날 아침이 된다', sleepB.mode === 'morning', JSON.stringify(sleepB));
  await sleep(1400);
  const afterBoth = await st(A.page);
  check('날짜가 하루 넘어간다', afterBoth.day === dayBeforeSleep + 1, `${dayBeforeSleep} → ${afterBoth.day}`);
  check('아침이 되면 꿈결 산책이 풀린다', await A.page.evaluate(() => !window.__cozy.G.dream));
  const clockMorning = await A.page.evaluate(() => window.__cozy.clock);
  check('아침 시계는 06:00 근처다', clockMorning.minute >= 360 && clockMorning.minute < 375, String(Math.round(clockMorning.minute)));
  await closeModals(A.page);
  await closeModals(B.page);
  await A.page.screenshot({ path: `${OUT}/10-morning.png` });

  // ── 8. 혼자일 때 잠자리 ─────────────────────────
  console.log('\n[8] 혼자일 때 하루 마감');
  await B.ctx.close();
  await sleep(1200);
  await enterHome(A.page);
  await setClock(A.page, 1215);
  const dayBeforeSolo = (await st(A.page)).day;
  const solo = await A.page.evaluate(() => window.__cozy.sleepNow());
  check('혼자면 기다리지 않고 바로 다음 날이 된다', solo.mode === 'morning', JSON.stringify(solo));
  await sleep(900);
  const afterSolo = await st(A.page);
  check('혼자 마감해도 날짜가 넘어간다', afterSolo.day === dayBeforeSolo + 1, `${dayBeforeSolo} → ${afterSolo.day}`);
  check('새 날에는 채집 자리가 다시 나 있다', Object.keys(afterSolo.collected).length === 0);
  await closeModals(A.page);

  // ── 9. 새벽 02:00 자동 마감 ─────────────────────
  console.log('\n[9] 새벽 02:00 자동 마감');
  const dayBeforeAuto = (await st(A.page)).day;
  await setClock(A.page, 1552);
  await sleep(12000);
  const afterAuto = await st(A.page);
  check('새벽 02:00가 지나면 자동으로 다음 날이 된다', afterAuto.day === dayBeforeAuto + 1, `${dayBeforeAuto} → ${afterAuto.day}`);
  const autoClock = await A.page.evaluate(() => window.__cozy.clock);
  check('자동 마감 뒤 시계는 아침 06:00로 돌아간다', autoClock.minute >= 360 && autoClock.minute < 380, String(Math.round(autoClock.minute)));
  await closeModals(A.page);

  // ── 10. 모바일 ─────────────────────────────────
  console.log('\n[10] 모바일');
  const M = await newPlayer('M', {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  });
  await M.page.goto(BASE, { waitUntil: 'networkidle' });
  await M.page.fill('#name-input', '모바일');
  await M.page.tap('#enter-btn');
  await M.page.waitForSelector('#hud:not([hidden])');
  await sleep(1200);
  const mUi = await M.page.evaluate(() => {
    const d = document.documentElement;
    const pill = document.querySelector('#clock-pill').getBoundingClientRect();
    return {
      clock: document.querySelector('#clock-pill').innerText.replace(/\n/g, ' '),
      pillInside: pill.left >= 0 && pill.right <= innerWidth + 1,
      overflow: d.scrollWidth - d.clientWidth,
      pad: !document.querySelector('#mobile-pad').hidden,
    };
  });
  check('모바일에서도 시계가 화면 안에 보인다', mUi.pillInside && /일차/.test(mUi.clock) && mUi.overflow <= 0, `${mUi.clock} / overflow ${mUi.overflow}`);
  check('모바일에서 조이스틱·A 버튼이 그대로 보인다', mUi.pad);
  await M.page.tap('#codex-btn');
  await sleep(500);
  const mCodex = await M.page.evaluate(() => {
    const m = document.querySelector('#modal-body').getBoundingClientRect();
    return { open: !document.querySelector('#modal').hidden, bottom: Math.round(innerHeight - m.bottom), w: Math.round(m.width) };
  });
  check('모바일에서 도감이 바텀시트로 열린다', mCodex.open && mCodex.bottom <= 1 && mCodex.w >= 389, JSON.stringify(mCodex));
  await M.page.screenshot({ path: `${OUT}/11-mobile-codex.png` });
  await closeModals(M.page);

  const mp = await M.page.evaluate(() => {
    const s = window.__cozy.state;
    const h = s.houses.find((x) => x.id === s.me.houseId);
    const r = window.__cozy.plotRect(h.slot, 1);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 + 10 };
  });
  await M.page.evaluate(([x, y]) => { window.__cozy.G.pos.x = x; window.__cozy.G.pos.y = y; }, [mp.x, mp.y]);
  await sleep(500);
  const actLabel = await M.page.locator('#action-btn').innerText();
  check('모바일 텃밭 곁에서 A 버튼이 심기를 보여 준다', /심기|텃밭/.test(actLabel), actLabel.replace(/\n/g, ' '));
  await M.page.tap('#action-btn');
  await sleep(600);
  check('모바일에서 씨앗 고르기가 열린다', await M.page.evaluate(() => !document.querySelector('#modal').hidden && /심기/.test(document.querySelector('#modal-body').innerText)));
  await M.page.screenshot({ path: `${OUT}/12-mobile-farm.png` });
  await closeModals(M.page);
  await M.ctx.close();

  check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('테스트 실행', false, String(e && e.stack ? e.stack.split('\n')[0] : e));
  console.error(e);
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
if (failed.length) {
  console.log('실패:');
  for (const f of failed) console.log(' -', f.name, f.extra);
  process.exit(1);
}
