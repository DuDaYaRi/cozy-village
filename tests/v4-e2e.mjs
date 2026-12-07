// 포근한 마을 v4 — 화각·조이스틱·걷기 모션 검증
// 사용: BASE=http://127.0.0.1:8787 node tests/v4-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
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

async function openMobile(label, viewport) {
  const ctx = await browser.newContext({
    viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function enter(page, name) {
  await page.fill('#name-input', name);
  await page.tap('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForTimeout(1100);
}
async function joyRect(page) {
  return page.evaluate(() => {
    const r = document.querySelector('#joystick').getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height, bottom: innerHeight - r.bottom };
  });
}
async function teleport(page, x, y) {
  await page.evaluate(([x, y]) => {
    const G = window.__cozy.G;
    G.pos.x = x; G.pos.y = y; G.walk.lx = x; G.walk.ly = y;
    G.tapTarget = null; G.tapMarker = null;
  }, [x, y]);
  await page.waitForTimeout(200);
}

try {
  // ══════════ 모바일 390×844 ══════════
  console.log('\n[모바일 390×844 · 화각]');
  const M = await openMobile('M', { width: 390, height: 844 });
  const mp = M.page;
  await enter(mp, '유준');
  const z = await mp.evaluate(() => window.__cozy.G.zoom);
  check('모바일 기본 화각이 캐릭터 중심의 근접 배율(0.8~0.95)이다', z >= 0.8 && z <= 0.95, String(z.toFixed(3)));
  check('모바일 캐릭터가 화면에서 55px 이상으로 그려진다', 72 * z >= 55, `${Math.round(72 * z)}px`);

  console.log('\n[모바일 · 조이스틱 위치]');
  let jr = await joyRect(mp);
  check('조이스틱이 좌측 모서리에서 28px 이상 안쪽에 있다', jr.left >= 28 - 0.5, `left ${Math.round(jr.left)}px`);
  check('조이스틱이 아래 모서리에서 92px 이상 위에 있다', jr.bottom >= 92 - 0.5, `bottom ${Math.round(jr.bottom)}px`);
  const home = { ...jr };

  // 플로팅 조이스틱 — 왼쪽 아래 빈 곳을 누르면 그 지점으로 받침이 따라옵니다.
  await mp.mouse.move(150, 560);
  await mp.mouse.down();
  await sleep(80);
  let fl = await joyRect(mp);
  check('왼쪽 아래 빈 곳을 누르면 조이스틱 받침이 그 지점으로 온다', Math.hypot(fl.cx - 150, fl.cy - 560) < 6, `${Math.round(fl.cx)},${Math.round(fl.cy)}`);
  // 왼쪽·아래로 끝까지 밀어도 받침이 화면 안에 남습니다.
  await mp.mouse.move(8, 838, { steps: 4 });
  await sleep(120);
  const joy = await mp.evaluate(() => ({ ...window.__cozy.G.joy }));
  fl = await joyRect(mp);
  check('왼쪽·아래로 끝까지 밀어도 조이스틱이 화면 밖으로 나가지 않는다',
    fl.left >= 0 && fl.top >= 0 && fl.left + fl.w <= 390 && fl.top + fl.h <= 844,
    `${Math.round(fl.left)},${Math.round(fl.top)}`);
  check('왼쪽·아래 방향 입력이 살아 있다', joy.active && joy.x < -0.4 && joy.y > 0.4, `x ${joy.x.toFixed(2)}, y ${joy.y.toFixed(2)}`);
  const beforeJoy = await mp.evaluate(() => ({ ...window.__cozy.G.pos }));
  await mp.mouse.up();
  await sleep(400);
  jr = await joyRect(mp);
  check('손을 떼면 조이스틱이 제자리로 돌아온다',
    Math.abs(jr.cx - home.cx) < 2 && Math.abs(jr.cy - home.cy) < 2,
    `${Math.round(jr.cx)},${Math.round(jr.cy)} (home ${Math.round(home.cx)},${Math.round(home.cy)})`);
  check('플로팅 조이스틱으로 실제로 걸어간다', beforeJoy.x !== undefined && (await mp.evaluate(() => window.__cozy.G.walk.phase)) > 0);

  console.log('\n[모바일 · 걷기 모션]');
  await teleport(mp, 700, 900);
  const w0 = await mp.evaluate(() => ({ ...window.__cozy.G.walk }));
  await mp.keyboard.down('ArrowRight');
  let maxBlend = 0, maxDust = 0;
  for (let i = 0; i < 10; i++) {
    await sleep(80);
    const s = await mp.evaluate(() => ({ b: window.__cozy.G.walk.blend, d: window.__cozy.dustCount }));
    maxBlend = Math.max(maxBlend, s.b);
    maxDust = Math.max(maxDust, s.d);
  }
  const w1 = await mp.evaluate(() => ({ ...window.__cozy.G.walk }));
  await mp.keyboard.up('ArrowRight');
  check('걸을 때 보행 블렌드가 또렷하게 올라간다', maxBlend > 0.85, maxBlend.toFixed(2));
  check('걸음 거리에 맞춰 보행 위상이 쌓인다', w1.phase - w0.phase > 5, `+${(w1.phase - w0.phase).toFixed(1)}rad`);
  check('발이 땅에 닿을 때 흙먼지가 피어난다', maxDust > 0, `${maxDust}개`);
  check('방향 전환이 즉시 반영된다', (await mp.evaluate(() => window.__cozy.G.dir)) === 'right');

  await mp.keyboard.down('ArrowUp');
  await sleep(90);
  const dirNow = await mp.evaluate(() => window.__cozy.G.dir);
  await mp.keyboard.up('ArrowUp');
  check('위로 꺾으면 곧바로 위 방향으로 바뀐다', dirNow === 'up', dirNow);

  await sleep(700);
  const idle = await mp.evaluate(() => window.__cozy.G.walk.blend);
  check('멈추면 곧바로 정지 자세로 돌아온다', idle < 0.05, idle.toFixed(3));

  // 한 걸음 주기: 같은 거리를 걸으면 위상도 같은 만큼 쌓입니다.
  await teleport(mp, 700, 900);
  await mp.evaluate(() => { window.__cozy.G.walk.phase = 0; });
  await mp.keyboard.down('ArrowRight');
  await sleep(500);
  await mp.keyboard.up('ArrowRight');
  await sleep(120);
  const ph1 = await mp.evaluate(() => window.__cozy.G.walk.phase);
  await teleport(mp, 700, 900);
  await mp.evaluate(() => { window.__cozy.G.walk.phase = 0; });
  await mp.keyboard.down('ArrowRight');
  await sleep(1000);
  await mp.keyboard.up('ArrowRight');
  await sleep(120);
  const ph2 = await mp.evaluate(() => window.__cozy.G.walk.phase);
  check('보행 위상이 이동 거리에 비례한다', ph2 > ph1 * 1.4 && ph2 < ph1 * 2.9, `${ph1.toFixed(1)} → ${ph2.toFixed(1)}`);

  console.log('\n[모바일 · 걷는 주민]');
  const vs = [];
  for (let i = 0; i < 14; i++) {
    vs.push(await mp.evaluate(() => Object.fromEntries(Object.entries(window.__cozy.vpos).map(([k, v]) => [k, { x: v.x, y: v.y, blend: v.blend, phase: v.phase }]))));
    await sleep(450);
  }
  const movedKeys = Object.keys(vs[0]).filter((k) => vs.some((s) => Math.hypot(s[k].x - vs[0][k].x, s[k].y - vs[0][k].y) > 2));
  const blended = Object.keys(vs[0]).some((k) => vs.some((s) => s[k].blend > 0.25));
  check('동물 주민들이 제자리에 서 있지 않고 거닌다', movedKeys.length >= 1, movedKeys.join(','));
  check('거니는 주민도 같은 보행 리듬(블렌드)을 쓴다', blended);
  await teleport(mp, 590, 862);
  const act = await mp.locator('#action-btn').innerText();
  check('거닐어도 주민과의 상호작용이 유지된다', act.includes('달이'), act.replace(/\n/g, ' '));

  check('모바일 콘솔 오류 없음', errors.filter((e) => e.startsWith('[M]')).length === 0, errors.slice(0, 2).join(' | '));
  await M.ctx.close();

  // ══════════ 375px / 가로 ══════════
  console.log('\n[모바일 375×667 · 844×390]');
  const S = await openMobile('S', { width: 375, height: 667 });
  await enter(S.page, '유준');
  const sj = await joyRect(S.page);
  check('375px에서도 조이스틱이 모서리에서 떨어져 있다', sj.left >= 28 - 0.5 && sj.bottom >= 92 - 0.5, `left ${Math.round(sj.left)}, bottom ${Math.round(sj.bottom)}`);
  await S.ctx.close();

  const L = await openMobile('L', { width: 844, height: 390 });
  await enter(L.page, '유준');
  const lz = await L.page.evaluate(() => window.__cozy.G.zoom);
  const lj = await joyRect(L.page);
  check('가로 화면에서도 근접 화각(0.8~0.95)과 조이스틱 여백을 지킨다', lz >= 0.8 && lz <= 0.95 && lj.left >= 28 - 0.5 && lj.bottom >= 92 - 0.5, `zoom ${lz.toFixed(2)}, left ${Math.round(lj.left)}, bottom ${Math.round(lj.bottom)}`);
  await L.ctx.close();

  // ══════════ 데스크톱 ══════════
  console.log('\n[데스크톱 1280×800]');
  const D = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const dp = await D.newPage();
  watch(dp, 'D');
  await dp.goto(BASE, { waitUntil: 'networkidle' });
  await dp.fill('#name-input', '유준');
  await dp.click('#enter-btn');
  await dp.waitForSelector('#hud:not([hidden])');
  await dp.waitForTimeout(1100);
  const dz = await dp.evaluate(() => window.__cozy.G.zoom);
  check('데스크톱 화각이 근접 배율(폭/780)로 좁혀졌다', dz >= 1.5 && dz <= 2.2 && Math.abs(dz - 1280 / 780) < 0.01, String(dz.toFixed(3)));
  check('데스크톱 캐릭터가 90px 이상으로 그려진다', 72 * dz >= 90, `${Math.round(72 * dz)}px`);
  await dp.evaluate(() => { const h = window.__cozy.state.houses[0]; window.__cozy.enterHouse(h); });
  await dp.waitForTimeout(600);
  const room = await dp.evaluate(() => ({ z: window.__cozy.G.zoom, scene: window.__cozy.G.scene }));
  check('집 안 화각도 캐릭터와 가구가 가깝게 보인다', room.scene.startsWith('house:') && room.z >= 1.3, String(room.z.toFixed(3)));
  check('데스크톱 콘솔 오류 없음', errors.filter((e) => e.startsWith('[D]')).length === 0, errors.slice(0, 2).join(' | '));
  await D.close();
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
