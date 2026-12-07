// 포근한 마을 v5 — 스타듀밸리식 4프레임 보행 · 내 농장(마당) · 건물 · 닭 E2E
// 사용: sh tests/run-local.sh tests/v5-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-v5/test-shots';
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok, extra });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
function watch(page, label) {
  page.on('console', (m) => {
    const t = m.text();
    if (m.type() === 'error' && !/Failed to load resource/.test(t)) errors.push(`[${label}] ${t}`);
  });
  page.on('pageerror', (e) => errors.push(`[${label}] PAGEERROR ${e.message}`));
}

async function openDesktop(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function openMobile(label) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function enter(page, name) {
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForTimeout(1100);
}
const api = (page, type, payload = {}) => page.evaluate(async ([type, payload]) => {
  const s = JSON.parse(localStorage.getItem('cozy-village-session'));
  const r = await fetch('/api/action', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...s, type, payload }),
  });
  const j = await r.json();
  if (j.state) window.__cozy.G.__reg = j.state;
  return j;
}, [type, payload]);
const screenOf = (page, x, y) => page.evaluate(([x, y]) => {
  const G = window.__cozy.G;
  return { x: (x - G.cam.x) * G.zoom + innerWidth / 2, y: (y - G.cam.y) * G.zoom + innerHeight / 2 };
}, [x, y]);
const state = (page) => page.evaluate(() => window.__cozy.state);
const farmOf = (page, id) => page.evaluate((id) => window.__cozy.farmData(id), id);
async function teleport(page, x, y) {
  await page.evaluate(([x, y]) => {
    const G = window.__cozy.G;
    G.pos.x = x; G.pos.y = y;
    G.walk.lx = x; G.walk.ly = y;
    G.tapTarget = null; G.tapMarker = null; G.tapTool = null;
  }, [x, y]);
  await page.waitForTimeout(260);
}
async function clickWorld(page, x, y) {
  const p = await screenOf(page, x, y);
  await page.mouse.click(p.x, p.y);
}

try {
  // ══════════ 데스크톱 · 보행 모션 ══════════
  console.log('\n[보행 모션]');
  const A = await openDesktop('A');
  const pa = A.page;
  await enter(pa, '유준');
  const sheets = await pa.evaluate(() => ['walk-boy-front', 'walk-boy-back', 'walk-boy-side', 'walk-girl-front']
    .map((k) => { const im = document.querySelector('canvas'); return true; }));
  const sheetLoaded = await pa.evaluate(() => Object.keys(window.__cozy.G).length > 0 &&
    ['walk-boy-front', 'walk-boy-back', 'walk-boy-side', 'walk-girl-front', 'walk-girl-back', 'walk-girl-side']
      .every((k) => {
        // IMG 는 모듈 내부라 __cozy 에 없으므로 이미지 요청 성공으로 확인합니다.
        return performance.getEntriesByType('resource').some((e) => e.name.endsWith(`/assets/${k}.png`) && e.responseStatus !== 404);
      }));
  check('보행 시트 6장(소년·소녀 × 정면·후면·측면)을 불러왔다', sheetLoaded);

  const dims = await pa.evaluate(async () => {
    const im = new Image();
    im.src = '/assets/walk-boy-side.png';
    await im.decode();
    return { w: im.naturalWidth, h: im.naturalHeight };
  });
  check('보행 시트가 4프레임 가로 띠(240×4=960)', dims.w === 960 && dims.h === 312, `${dims.w}×${dims.h}`);

  await teleport(pa, 700, 900);
  await pa.evaluate(() => { window.__cozy.G.walk.phase = 0; });
  await pa.keyboard.down('ArrowRight');
  const frames = new Set();
  for (let i = 0; i < 14; i++) { frames.add(await pa.evaluate(() => window.__cozy.walkFrame)); await sleep(80); }
  await pa.keyboard.up('ArrowRight');
  check('걷는 동안 4프레임이 모두 재생된다', [0, 1, 2, 3].every((f) => frames.has(f)), [...frames].sort().join(','));
  await sleep(600);
  check('멈추면 0번 프레임으로 돌아온다', (await pa.evaluate(() => window.__cozy.walkFrame)) === 0);

  // ══════════ 마을의 마당 문 → 내 농장 ══════════
  console.log('\n[내 농장 진입]');
  const myId = (await state(pa)).me.id;
  await teleport(pa, 420 + 196, 470 + 64 + 60);
  await sleep(400);
  const gateAct = await pa.locator('#action-btn').innerText();
  check('집 옆 마당 문에서 마당으로 갈 수 있다', /마당/.test(gateAct), gateAct.replace(/\n/g, ' '));
  await pa.keyboard.press('e');
  await sleep(900);
  let scene = await pa.evaluate(() => window.__cozy.G.scene);
  check('마당 문으로 내 농장에 들어왔다', scene === 'farm:' + myId, scene);
  check('마당에 도구 막대(손·괭이·물·씨앗)가 보인다', await pa.isVisible('#farm-toolbar') &&
    (await pa.locator('#farm-toolbar [data-tool]').count()) === 4);
  await pa.screenshot({ path: `${SHOT}/1-내농장-전경.png` });

  // ══════════ 자유 농사 ══════════
  console.log('\n[자유 농사]');
  await pa.evaluate(() => window.__cozy.selectTool('hoe'));
  check('괭이 도구 선택', (await pa.evaluate(() => window.__cozy.tool)) === 'hoe');
  await clickWorld(pa, 584, 664);
  await sleep(4000);
  let plots = (await farmOf(pa, myId)).plots;
  check('탭한 칸을 괭이로 갈아 밭을 만들었다', plots.some((p) => p.gx === 0 && p.gy === 0 && p.tilled), JSON.stringify(plots));
  await pa.screenshot({ path: `${SHOT}/2-괭이로-밭갈기.png` });

  await pa.evaluate(() => window.__cozy.selectTool('seed'));
  await clickWorld(pa, 584, 664);
  await sleep(1800);
  check('씨앗 도구로 심기 창이 열린다', await pa.isVisible('#modal'));
  const plantBtn = pa.locator('#modal-body [data-fplant]').first();
  if (await plantBtn.count()) await plantBtn.click();
  await sleep(1200);
  plots = (await farmOf(pa, myId)).plots;
  check('갈아 놓은 밭에 순무 씨앗을 심었다', plots.some((p) => p.gx === 0 && p.gy === 0 && p.item === 'c-turnip'));

  await pa.evaluate(() => window.__cozy.selectTool('water'));
  await clickWorld(pa, 584, 664);
  await sleep(1800);
  plots = (await farmOf(pa, myId)).plots;
  check('물뿌리개로 작물에 물을 줬다', plots.some((p) => p.gx === 0 && p.gy === 0 && p.watered));

  // 이틀 뒤 수확 — 물을 준 밭은 하루에 2씩 자랍니다.
  await api(pa, 'endday');
  await api(pa, 'endday');
  await pa.evaluate(() => window.__cozy.refresh());
  await sleep(900);
  plots = (await farmOf(pa, myId)).plots;
  check('이틀 뒤 순무가 다 자랐다', plots.some((p) => p.gx === 0 && p.gy === 0 && p.ready));
  await pa.screenshot({ path: `${SHOT}/3-다자란-농사.png` });
  await pa.evaluate(() => window.__cozy.selectTool('hand'));
  await clickWorld(pa, 584, 664);
  await sleep(1800);
  const inv = (await state(pa)).inventory;
  check('다 자란 순무를 손으로 수확했다', (inv['c-turnip'] || 0) >= 1);

  // ══════════ 농장 건물 · 닭 ══════════
  console.log('\n[닭장과 닭]');
  await api(pa, 'grant', { coins: 2500 });
  await pa.evaluate(() => window.__cozy.refresh());
  await sleep(500);
  await pa.click('#shop-btn');
  await sleep(300);
  await pa.click('#modal-body [data-shoptab="farm"]');
  await sleep(300);
  check('상점에 농장 탭이 있다', (await pa.locator('#modal-body [data-buy="b-coop"]').count()) === 1);
  await pa.screenshot({ path: `${SHOT}/5-상점-농장탭.png` });
  await pa.click('#modal-body [data-buy="b-coop"]');
  await sleep(700);
  check('닭장(450벨)을 샀다', ((await state(pa)).inventory['b-coop'] || 0) === 1);
  await pa.click('#modal-body [data-close]');
  await sleep(300);

  await pa.click('#farm-build-btn');
  await sleep(300);
  check('짓기 막대가 열린다', await pa.isVisible('#farm-buildbar'));
  await pa.locator('#farm-build-tray .tray-item').first().click();
  await sleep(200);
  await teleport(pa, 760, 800);
  await clickWorld(pa, 930, 730);
  await sleep(1200);
  let farm = await farmOf(pa, myId);
  check('마당에 닭장을 세웠다', farm.buildings.some((b) => b.kind === 'b-coop'), JSON.stringify(farm.buildings));
  await pa.click('#farm-build-cancel');
  await sleep(300);

  await pa.click('#shop-btn');
  await sleep(250);
  await pa.click('#modal-body [data-shoptab="farm"]');
  await sleep(250);
  const adoptBtn = pa.locator('#modal-body [data-adopt]');
  check('닭장을 지은 뒤 병아리 입양 버튼이 생긴다', (await adoptBtn.count()) === 1);
  if (await adoptBtn.count()) await adoptBtn.click();
  await sleep(900);
  await pa.click('#modal-body [data-close]');
  await sleep(400);
  farm = await farmOf(pa, myId);
  const hen = farm.animals[0];
  check('암탉을 입양했다', !!hen && hen.kind === 'hen', hen ? `${hen.name} ♥${hen.hearts}` : 'none');
  if (!hen) throw new Error('닭 입양 실패');

  await teleport(pa, hen.x, hen.y + 30);
  await sleep(500);
  const henAct = await pa.locator('#action-btn').innerText();
  check('닭 곁에서 쓰다듬기 동작이 뜬다', /쓰다듬기/.test(henAct), henAct.replace(/\n/g, ' '));
  await pa.keyboard.press('e');
  await sleep(900);
  farm = await farmOf(pa, myId);
  check('닭을 쓰다듬어 마음이 올랐다', farm.animals[0].petted === true && farm.animals[0].points > 0, `points ${farm.animals[0].points}`);
  await pa.screenshot({ path: `${SHOT}/4-닭장과-닭.png` });

  await api(pa, 'buy', { item: 'feed' });
  await pa.evaluate(() => window.__cozy.refresh());
  await sleep(500);
  // 닭은 마당을 거닐기 때문에, 먹이를 주기 전에 지금 서 있는 자리로 다시 다가갑니다.
  const henNow = await pa.evaluate((id) => {
    const st = window.__cozy.animals[id];
    return st ? { x: st.x, y: st.y } : null;
  }, hen.id);
  if (henNow) await teleport(pa, henNow.x, henNow.y + 28);
  await sleep(400);
  await pa.keyboard.press('e');
  await sleep(900);
  farm = await farmOf(pa, myId);
  check('닭에게 모이를 줬다', farm.animals[0].fed === true);

  await api(pa, 'endday');
  await pa.evaluate(() => window.__cozy.refresh());
  await sleep(900);
  farm = await farmOf(pa, myId);
  check('다음 날 아침 달걀이 생겼다', !!farm.animals[0].egg, JSON.stringify(farm.animals[0].egg));
  if (farm.animals[0].egg) {
    const egg = farm.animals[0].egg;
    await teleport(pa, egg.x + 26, egg.y + 30);
    await sleep(400);
    const eggAct = await pa.locator('#action-btn').innerText();
    check('달걀 곁에서 줍기 동작이 뜬다', /줍기/.test(eggAct), eggAct.replace(/\n/g, ' '));
    await pa.keyboard.press('e');
    await sleep(900);
    check('달걀을 주워 가방에 넣었다', ((await state(pa)).inventory['p-egg'] || 0) >= 1);
    await pa.screenshot({ path: `${SHOT}/6-달걀-수확.png` });
  }

  // ══════════ 친구 농장 방문 ══════════
  console.log('\n[친구 농장]');
  const code = (await state(pa)).village.code;
  const B = await openDesktop('B');
  const pb = B.page;
  await pb.goto(BASE, { waitUntil: 'networkidle' });
  await pb.click('.tab[data-tab="join"]');
  await pb.fill('#code-input', code);
  await pb.fill('#name-input', '지우');
  await pb.click('#enter-btn');
  await pb.waitForSelector('#hud:not([hidden])');
  await sleep(1200);
  const bId = (await state(pb)).me.id;
  await pb.evaluate((id) => window.__cozy.enterFarm(id), myId);
  await sleep(1000);
  check('친구 농장에 놀러 갈 수 있다', (await pb.evaluate(() => window.__cozy.G.scene)) === 'farm:' + myId);
  check('친구 농장에서는 짓기·꾸미기 버튼이 숨는다',
    !(await pb.isVisible('#farm-build-btn')) && !(await pb.isVisible('#farm-decor-btn')));
  const bFarm = await farmOf(pb, myId);
  check('친구 농장의 닭장과 닭이 보인다', bFarm.buildings.length === 1 && bFarm.animals.length === 1);
  await pb.screenshot({ path: `${SHOT}/7-친구농장-방문.png` });

  // A 화면에 B가 같은 마당에 서 있는지
  await pa.evaluate(() => window.__cozy.enterFarm(window.__cozy.state.me.id));
  await sleep(700);
  const sameScene = await pa.evaluate((id) => {
    const r = window.__cozy.G.remotes.get(id);
    return r ? r.scene : null;
  }, bId);
  check('내 마당에 친구가 함께 보인다', sameScene === 'farm:' + myId, String(sameScene));

  // 친구가 내 작물에 물을 줄 수 있다
  await api(pa, 'till', { gx: 1, gy: 0 });
  await api(pa, 'grantseed', { seed: 'seed-c-turnip', n: 2 });
  await api(pa, 'farmplant', { gx: 1, gy: 0, seed: 'seed-c-turnip' });
  await pb.evaluate(() => window.__cozy.refresh());
  await sleep(700);
  const bWater = await pb.evaluate(async () => {
    const res = await window.__cozy.action('farmwater', { gx: 1, gy: 0, owner: window.__cozy.farmOwner });
    return res;
  });
  check('친구 농장 작물에 물을 줄 수 있다', bWater.ok === true, bWater.message || '');
  await pb.screenshot({ path: `${SHOT}/8-친구와-함께-마당.png` });
  await B.ctx.close();

  // ══════════ 모바일 ══════════
  console.log('\n[모바일 마당]');
  const M = await openMobile('M');
  const mp = M.page;
  await enter(mp, '유준');
  const mid = (await state(mp)).me.id;
  await mp.evaluate((id) => window.__cozy.enterFarm(id), mid);
  await sleep(700);
  check('모바일에서도 도구 막대가 보인다', await mp.isVisible('#farm-toolbar'));
  const tools = await mp.locator('#farm-toolbar .ftool').evaluateAll((els) => els.map((e) => {
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) };
  }));
  check('도구 버튼이 손가락으로 누를 수 있는 크기(44px 이상)다', tools.every((t) => t.w >= 44 && t.h >= 44), JSON.stringify(tools[0]));
  const joy = await mp.evaluate(() => {
    const r = document.querySelector('#joystick').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  });
  const overlap = tools.some((t) => !(t.right < joy.left || t.left > joy.right || t.bottom < joy.top || t.top > joy.bottom));
  check('도구 막대가 조이스틱과 겹치지 않는다', !overlap, JSON.stringify(joy));
  await mp.tap('#farm-toolbar [data-tool="hoe"]');
  await sleep(300);
  check('모바일에서 도구를 탭으로 바꾼다', (await mp.evaluate(() => window.__cozy.tool)) === 'hoe');
  // 탭 이동으로 밭 갈기
  await mp.evaluate(() => { const G = window.__cozy.G; G.pos.x = 600; G.pos.y = 700; G.walk.lx = 600; G.walk.ly = 700; });
  await sleep(400);
  const tile = await screenOf(mp, 584, 664);
  await mp.touchscreen.tap(tile.x, tile.y);
  await sleep(4200);
  const mPlots = (await farmOf(mp, mid)).plots;
  check('모바일 탭으로 밭을 갈았다', mPlots.some((p) => p.gx === 0 && p.gy === 0 && p.tilled), JSON.stringify(mPlots));
  await mp.screenshot({ path: `${SHOT}/9-모바일-마당.png` });

  check('모바일 콘솔 오류 없음', errors.filter((e) => e.startsWith('[M]')).length === 0, errors.slice(0, 2).join(' | '));
  check('데스크톱 콘솔 오류 없음', errors.filter((e) => e.startsWith('[A]') || e.startsWith('[B]')).length === 0, errors.slice(0, 2).join(' | '));
  await M.ctx.close();
  await A.ctx.close();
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
