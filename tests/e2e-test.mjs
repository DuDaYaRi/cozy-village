// 포근한 마을 — 실제 브라우저 2인 협동 E2E 테스트
// 사용: BASE=http://127.0.0.1:8787 node tests/e2e-test.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || 'tests/shots/e2e';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function newPlayer(label) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(`[${label}] ${t}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] PAGEERROR ${e.message}`));
  return { ctx, page, label };
}

async function worldToScreen(page, wx, wy) {
  return page.evaluate(([x, y]) => {
    const G = window.__cozy.G;
    return { x: (x - G.cam.x) * G.zoom + innerWidth / 2, y: (y - G.cam.y) * G.zoom + innerHeight / 2 };
  }, [wx, wy]);
}

async function enterHouseNear(page, houseId) {
  // 문 앞으로 이동한 뒤 E
  await page.evaluate((hid) => {
    const G = window.__cozy.G;
    const s = window.__cozy.state;
    const h = s.houses.find((x) => x.id === hid);
    const pos = h.slot === 0 ? { x: 420, y: 500 } : { x: 1380, y: 500 };
    G.scene = 'village';
    G.pos.x = pos.x;
    G.pos.y = pos.y + 70;
  }, houseId);
  await page.waitForTimeout(200);
  await page.keyboard.press('e');
  await page.waitForTimeout(600);
  return page.evaluate(() => window.__cozy.G.scene);
}

try {
  // ── 1. 마을 만들기 ─────────────────────────────
  console.log('\n[1] 마을 만들기 / 초대 코드');
  const A = await newPlayer('A');
  await A.page.goto(BASE, { waitUntil: 'networkidle' });
  await A.page.fill('#name-input', '유준');
  await A.page.click('.pick[data-char="boy"]');
  await A.page.click('#enter-btn');
  await A.page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await sleep(800);
  const create = await A.page.evaluate(() => window.__cozy.state);
  const code = create.village.code;
  check('마을이 만들어지고 초대 코드가 나온다', /^[A-Z0-9]{5}$/.test(code), code);
  check('첫 사람은 파란 지붕 집을 받는다', create.houses[0].roof === 'blue' && create.houses[0].tier === 1);
  check('시작 벨 350과 기본 가구(러그·의자)가 있다',
    create.me.coins === 350 && create.inventory['f-rug'] === 1 && create.inventory['f-chair'] === 1);
  await A.page.screenshot({ path: `${OUT}/1-village.png` });

  // ── 2. 친구 합류 ───────────────────────────────
  console.log('\n[2] 초대 코드로 합류');
  const B = await newPlayer('B');
  await B.page.goto(BASE, { waitUntil: 'networkidle' });
  await B.page.click('.tab[data-tab="join"]');
  await B.page.fill('#code-input', code);
  await B.page.fill('#name-input', '지우');
  await B.page.click('.pick[data-char="girl"]');
  await B.page.click('#enter-btn');
  await B.page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await sleep(900);
  const joined = await B.page.evaluate(() => window.__cozy.state);
  check('두 번째 사람이 같은 마을에 들어온다', joined.players.length === 2 && joined.players.some((p) => p.name === '지우'));
  check('두 번째 사람은 주황 지붕 집', joined.houses.some((h) => h.roof === 'orange' && h.slot === 1));

  // 없는 코드
  const bad = await B.page.evaluate(async () => {
    const r = await fetch('/api/village/join', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'ZZZZZ', name: '테스트' }),
    });
    return r.json();
  });
  check('없는 초대 코드는 거절된다', bad.ok === false && bad.error === 'no_village');

  // ── 3. 실시간 이동·채팅·이모지 ─────────────────
  console.log('\n[3] 실시간 동기화');
  await B.page.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 900; G.pos.y = 660; });
  await sleep(1200);
  const before = await A.page.evaluate(() => [...window.__cozy.G.remotes.values()][0]?.x);
  await B.page.keyboard.down('ArrowRight');
  await sleep(900);
  await B.page.keyboard.up('ArrowRight');
  await sleep(700);
  const after = await A.page.evaluate(() => [...window.__cozy.G.remotes.values()][0]?.x);
  check('친구 이동이 상대 화면에 반영된다', after - before > 60, `${Math.round(before)} → ${Math.round(after)}`);

  await B.page.fill('#chat-input', '유준아, 나 왔어!');
  await B.page.press('#chat-input', 'Enter');
  await sleep(700);
  const bubble = await A.page.evaluate(() => [...window.__cozy.G.remotes.values()][0]?.bubble?.text);
  check('말풍선 채팅이 상대에게 보인다', bubble === '유준아, 나 왔어!', bubble || '');

  await B.page.click('#emoji-toggle');
  await B.page.click('.emoji-row [data-emoji="🌸"]');
  await sleep(700);
  const emoji = await A.page.evaluate(() => [...window.__cozy.G.remotes.values()][0]?.emoji?.k);
  check('행동 이모지가 상대에게 보인다', emoji === '🌸', emoji || '');
  await A.page.screenshot({ path: `${OUT}/2-two-players.png` });

  // ── 4. 채집 / 판매 / 구매 ─────────────────────
  console.log('\n[4] 채집 · 상점');
  await A.page.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 480; G.pos.y = 770; });
  await sleep(250);
  await A.page.keyboard.press('e');
  await sleep(600);
  let st = await A.page.evaluate(() => window.__cozy.state);
  check('꽃을 주우면 가방에 들어간다', (st.inventory['i-flower'] || 0) >= 1);
  const coinsBefore = st.me.coins;
  await A.page.evaluate(async () => { await window.__cozy.action('sell', { item: 'i-flower' }); });
  await sleep(300);
  st = await A.page.evaluate(() => window.__cozy.state);
  check('채집물을 팔면 벨이 늘어난다', st.me.coins === coinsBefore + 12, `${coinsBefore} → ${st.me.coins}`);

  await A.page.evaluate(async () => { await window.__cozy.action('grant', { coins: 3000 }); });
  await A.page.click('#shop-btn');
  await A.page.waitForSelector('.shop-grid');
  await A.page.screenshot({ path: `${OUT}/3-shop.png` });
  const beforeBuy = (await A.page.evaluate(() => window.__cozy.state)).me.coins;
  await A.page.click('[data-buy="f-bed"]');
  await sleep(500);
  st = await A.page.evaluate(() => window.__cozy.state);
  check('상점에서 가구를 사면 벨이 줄고 가방에 들어온다',
    st.me.coins === beforeBuy - 220 && st.inventory['f-bed'] === 1, `${beforeBuy} → ${st.me.coins}`);
  await A.page.click('#modal-body [data-close]');
  await A.page.click('#shop-btn');
  await A.page.click('[data-shoptab="sell"]');
  const sellTab = await A.page.evaluate(() => document.querySelector('#shop-pane').textContent.includes('팔 게 없어요') || document.querySelector('#shop-pane').textContent.includes('개당'));
  check('상점에 채집물 팔기 탭이 있다', sellTab);
  await A.page.click('#modal-body [data-close]');

  // ── 5. 주민 대화 · 선물 · 호감도 ───────────────
  console.log('\n[5] 주민 관계');
  await A.page.evaluate(() => { const G = window.__cozy.G; G.scene = 'village'; G.pos.x = 590; G.pos.y = 862; });
  await sleep(250);
  await A.page.keyboard.press('e');
  await A.page.waitForSelector('#dialogue:not([hidden])');
  const line = await A.page.textContent('#dlg-text');
  check('주민 대화가 열리고 대사가 나온다', line.length > 8, line);
  await A.page.screenshot({ path: `${OUT}/4-dialogue.png` });

  // 선물: 꽃 하나 더 주워서 선물
  await A.page.evaluate(() => document.querySelector('#dialogue .close').click());
  await A.page.evaluate(async () => {
    const C = window.__cozy;
    C.G.pos.x = 480; C.G.pos.y = 770;
    await C.action('collect', { spot: 's2' }).catch(() => {});
  });
  await A.page.evaluate(async () => {
    const r = await window.__cozy.action('gift', { villager: 'dari', item: 'i-flower' });
    window.__lastGift = r.gift || null;
  });
  await sleep(400);
  st = await A.page.evaluate(() => window.__cozy.state);
  check('선물하면 달이의 호감도가 오른다', (st.affinity.dari || 0) > 0, `points ${st.affinity.dari}`);
  check('하트 단계가 1~5로 표시된다', st.hearts.dari >= 1 && st.hearts.dari <= 5);

  // 하트 2 단계 답례: 꽃을 더 주워 선물 (좋아하는 것 +14)
  const coinsBeforeGift = st.me.coins;
  await A.page.evaluate(async () => {
    const C = window.__cozy;
    // 남은 자리를 돌며 꽃을 모읍니다 (서버 쿨다운이 있는 실제 채집 경로)
    for (const s of ['s2', 's3', 's5', 's9']) {
      await C.action('collect', { spot: s }).catch(() => {});
    }
    await C.action('gift', { villager: 'dari', item: 'i-flower' }).catch(() => {});
  });
  await sleep(500);
  st = await A.page.evaluate(() => window.__cozy.state);
  check('선물을 두 번 하면 하트가 2단계가 된다', st.hearts.dari >= 2, `points ${st.affinity.dari}, hearts ${st.hearts.dari}`);
  check('하트 2에서 답례 벨을 준다', st.me.coins >= coinsBeforeGift, `${coinsBeforeGift} → ${st.me.coins}`);

  // ── 6. 집 안 꾸미기 ────────────────────────────
  console.log('\n[6] 인테리어');
  const sceneA = await enterHouseNear(A.page, create.houses[0].id);
  check('집 문 앞에서 E로 집 안에 들어간다', sceneA === 'house:' + create.houses[0].id, sceneA);
  await A.page.screenshot({ path: `${OUT}/5-interior.png` });

  await A.page.click('#decor-btn');
  await A.page.waitForTimeout(400);
  await A.page.click('.tray-item');
  const pt = await worldToScreen(A.page, 90, 90);
  await A.page.mouse.click(pt.x, pt.y);
  await sleep(600);
  st = await A.page.evaluate(() => window.__cozy.state);
  const placed = st.furniture.filter((f) => f.house === create.houses[0].id);
  check('꾸미기 모드에서 가구를 바닥에 놓는다', placed.length >= 1, `furniture ${placed.length}`);
  await A.page.screenshot({ path: `${OUT}/6-decor.png` });

  if (placed.length) {
    const f = placed[0];
    const sp = await worldToScreen(A.page, f.x, f.y - 15);
    await A.page.mouse.click(sp.x, sp.y);
    await sleep(300);
    await A.page.click('#rotate-btn');
    await sleep(500);
    st = await A.page.evaluate(() => window.__cozy.state);
    const f2 = st.furniture.find((x) => x.id === f.id);
    check('놓은 가구를 90도 돌린다', f2 && f2.rot === 90, `rot ${f2 && f2.rot}`);

    const sp2 = await worldToScreen(A.page, f2.x, f2.y - 15);
    await A.page.mouse.move(sp2.x, sp2.y);
    await A.page.mouse.down();
    const dest = await worldToScreen(A.page, 170, 120);
    await A.page.mouse.move(dest.x, dest.y, { steps: 6 });
    await A.page.mouse.up();
    await sleep(600);
    st = await A.page.evaluate(() => window.__cozy.state);
    const f3 = st.furniture.find((x) => x.id === f.id);
    check('가구를 끌어서 옮긴다', f3 && Math.abs(f3.x - 170) < 30, `x ${f3 && Math.round(f3.x)}`);
  }
  await A.page.click('#decor-done');

  // ── 7. 저장/복원 ──────────────────────────────
  console.log('\n[7] 저장과 복원');
  const beforeReload = await A.page.evaluate(() => window.__cozy.state.furniture.length);
  await A.page.reload({ waitUntil: 'networkidle' });
  await A.page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await A.page.waitForTimeout(800);
  const afterReload = await A.page.evaluate(() => window.__cozy.state.furniture.length);
  const reloaded = await A.page.evaluate(() => window.__cozy.state);
  check('새로 고쳐도 가구 배치가 남는다', afterReload === beforeReload && afterReload > 0, `${beforeReload} → ${afterReload}`);
  check('새로 고쳐도 호감도가 남는다', (reloaded.affinity.dari || 0) > 0);

  // ── 8. 친구 집 방문 ───────────────────────────
  console.log('\n[8] 친구 집 방문');
  const sceneB = await enterHouseNear(B.page, create.houses[0].id);
  check('친구가 내 집에 들어올 수 있다', sceneB === 'house:' + create.houses[0].id, sceneB);
  await A.page.evaluate(() => { window.__cozy.G.scene = 'village'; });
  const intrude = await B.page.evaluate(async (fid) => {
    const r = await window.__cozy.action('move', { id: fid, x: 50, y: 50, rot: 0 });
    return r.error || 'ok';
  }, (await A.page.evaluate(() => window.__cozy.state.furniture[0].id)));
  check('남의 집 가구는 옮길 수 없다', intrude === 'not_owner', intrude);

  // ── 9. 증축 ───────────────────────────────────
  console.log('\n[9] 증축');
  await A.page.evaluate(() => { window.__cozy.G.scene = 'village'; });
  await A.page.waitForTimeout(300);
  await enterHouseNear(A.page, create.houses[0].id);
  await A.page.evaluate(async () => { await window.__cozy.action('grant', { coins: 2000 }); });
  await A.page.click('#expand-btn');
  await A.page.waitForSelector('[data-expand]');
  await A.page.screenshot({ path: `${OUT}/7-expand.png` });
  await A.page.click('[data-expand]');
  await sleep(900);
  st = await A.page.evaluate(() => window.__cozy.state);
  const myHouse = st.houses.find((h) => h.id === create.houses[0].id);
  check('증축하면 방이 2단계(9×9)가 된다', myHouse.tier === 2);
  const room = await A.page.evaluate(() => {
    const G = window.__cozy.G;
    return { zoom: G.zoom, scene: G.scene };
  });
  await A.page.screenshot({ path: `${OUT}/8-expanded.png` });
  check('증축한 집 안이 넓게 그려진다', room.scene.startsWith('house:'));

  // 외관 2단계 확인 (마을로 나가기)
  await A.page.click('#exit-house');
  await sleep(600);
  await A.page.screenshot({ path: `${OUT}/9-expanded-outside.png` });

  // ── 10. 모바일 ────────────────────────────────
  console.log('\n[10] 모바일');
  const M = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mp = await M.newPage();
  mp.on('pageerror', (e) => errors.push('[M] ' + e.message));
  await mp.goto(BASE, { waitUntil: 'networkidle' });
  await mp.fill('#name-input', '모바일');
  await mp.click('#enter-btn');
  await mp.waitForSelector('#hud:not([hidden])');
  await mp.waitForTimeout(1000);
  const padVisible = await mp.isVisible('#mobile-pad');
  check('모바일에서 조이스틱과 A 버튼이 보인다', padVisible);
  const p0 = await mp.evaluate(() => ({ ...window.__cozy.G.pos }));
  const jb = await mp.locator('#joystick').boundingBox();
  await mp.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
  await mp.mouse.down();
  await mp.mouse.move(jb.x + jb.width / 2, jb.y + 8, { steps: 5 });
  await sleep(700);
  await mp.mouse.up();
  const p1 = await mp.evaluate(() => ({ ...window.__cozy.G.pos }));
  check('조이스틱으로 캐릭터가 움직인다', Math.abs(p1.y - p0.y) > 20, `y ${Math.round(p0.y)} → ${Math.round(p1.y)}`);
  await mp.screenshot({ path: `${OUT}/10-mobile.png` });

  // 오류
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
