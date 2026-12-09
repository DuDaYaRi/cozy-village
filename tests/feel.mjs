// 포근한 마을 — 조작감 E2E
// · 서버가 느려도(1.5초 지연) 타격 순간 바로 장애물이 사라지고 아이템이 들어오는지
// · 서버가 거절하면 화면이 되돌아오는지
// · 들고 있는 도구와 상관없이 알맞은 도구로 치는지
// · 스윙 중 입력 기억 · 길게 누르기 연속 사용 · 스윙 중 제자리
// · 친구 화면에 바로(15초 폴링 없이) 반영되는지
// 사용: sh tests/run-local.sh tests/feel.mjs
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function open() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function enter(page, name, code) {
  if (code) {
    await page.click('.tab[data-tab="join"]');
    await page.fill('#code-input', code);
  }
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
  await page.waitForTimeout(400);
}
/** 장애물 하나를 골라 그 위 칸에 서서 아래를 봅니다. */
async function standAbove(page, kind, skip = []) {
  return page.evaluate(([kind, skip]) => {
    const g = window.__game;
    const o = g.state.obstacles.find((x) => x.kind === kind && !skip.includes(x.gx + ',' + x.gy) &&
      !g.state.obstacles.some((y) => y.gx === x.gx && y.gy === x.gy - 1));
    g.teleportTile(o.gx, o.gy - 1);
    g.face('down');
    return o;
  }, [kind, skip]);
}
const has = (page, gx, gy) => page.evaluate(([gx, gy]) => window.__game.OBS.has(gx + ',' + gy), [gx, gy]);
const invOf = (page, item) => page.evaluate((item) => window.__game.state.inventory[item] || 0, item);

const { page: p1 } = await open();
await enter(p1, '유준');
const code = await p1.evaluate(() => window.__game.state.village.code);

// ── 1. 서버가 1.5초 느려도 타격 순간 바로 반영 ──
let delay = 1500;
await p1.route('**/api/action', async (route) => {
  await sleep(delay);
  await route.continue();
});
{
  const o = await standAbove(p1, 'stone');
  await p1.evaluate(() => window.__game.setTool('hoe')); // 일부러 다른 도구를 들고
  const wood0 = await invOf(p1, 'stone');
  const t0 = Date.now();
  await p1.evaluate(() => window.__game.useTool());
  await p1.waitForFunction(([gx, gy]) => !window.__game.OBS.has(gx + ',' + gy), [o.gx, o.gy], { timeout: 3000 });
  const ms = Date.now() - t0;
  check('느린 서버(1.5초)에서도 돌이 바로 사라짐', ms < 600, `${ms}ms`);
  const popup = await p1.evaluate(() => [...document.querySelectorAll('.pickup')].map((e) => e.textContent).join(' | '));
  check('획득 팝업 "+1 돌멩이" 가 바로 뜸', /\+1 돌멩이/.test(popup), popup);
  check('가방에 바로 들어옴', (await invOf(p1, 'stone')) === wood0 + 1);
  const tool = await p1.evaluate(() => window.__game.swing.tool);
  check('괭이를 들고 있어도 곡괭이로 침', tool === 'pickaxe', tool);
  check('선택한 도구는 그대로 괭이', (await p1.evaluate(() => window.__game.G.tool)) === 'hoe');
  await sleep(delay + 600);
  check('서버 응답 뒤에도 그대로(깜빡임 없음)', !(await has(p1, o.gx, o.gy)) && (await invOf(p1, 'stone')) === wood0 + 1);
}

// ── 2. 서버가 거절하면 되돌아옴 ────────────────
{
  delay = 300;
  await p1.unroute('**/api/action');
  await p1.route('**/api/action', async (route) => {
    await sleep(delay);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'nothing', message: '방금 다른 사람이 치웠어요.' }) });
  });
  const o = await standAbove(p1, 'weed');
  const fiber0 = await invOf(p1, 'fiber');
  await p1.evaluate(() => window.__game.useTool());
  await p1.waitForFunction(([gx, gy]) => !window.__game.OBS.has(gx + ',' + gy), [o.gx, o.gy], { timeout: 3000 });
  await p1.waitForFunction(([gx, gy]) => window.__game.OBS.has(gx + ',' + gy), [o.gx, o.gy], { timeout: 4000 }).catch(() => {});
  check('거절되면 잡초가 다시 나타남', await has(p1, o.gx, o.gy));
  check('거절되면 가방도 원래대로', (await invOf(p1, 'fiber')) === fiber0);
  const toastText = await p1.textContent('#toast');
  check('거절 이유를 알려 줌', /다른 사람/.test(toastText || ''), toastText);
  await p1.unroute('**/api/action');
}

// ── 3. 스윙 중 입력 기억 · 길게 누르기 · 제자리 ──
{
  // 오른쪽으로 4칸이 트인 농장 빈자리
  await p1.evaluate(() => {
    const g = window.__game;
    const free = (x, y) => g.cfg.ground[y][x] === '.' && !g.OBS.has(x + ',' + y);
    for (let y = 16; y <= 30; y++) for (let x = 6; x <= 22; x++) {
      if ([0, 1, 2, 3, 4].every((d) => free(x + d, y) && free(x + d, y + 1))) {
        g.teleportTile(x, y); g.face('down'); g.setTool('hand'); return;
      }
    }
  });
  await sleep(300);
  const c0 = await p1.evaluate(() => window.__game.G.swingCount || 0);
  await p1.evaluate(() => window.__game.useTool());
  await sleep(60);
  await p1.evaluate(() => window.__game.useTool()); // 스윙 초반 — 버리지 않고 기억
  await sleep(900);
  const c1 = await p1.evaluate(() => window.__game.G.swingCount || 0);
  check('스윙 초반에 누른 입력도 이어서 실행', c1 - c0 === 2, `스윙 ${c1 - c0}번`);

  await p1.keyboard.down('Space');
  await sleep(1400);
  await p1.keyboard.up('Space');
  const c2 = await p1.evaluate(() => window.__game.G.swingCount || 0);
  check('스페이스를 누르고 있으면 계속 휘두름', c2 - c1 >= 3, `1.4초에 ${c2 - c1}번`);
  await sleep(500);

  const x0 = await p1.evaluate(() => { window.__game.useTool(); return window.__game.G.player.x; });
  await p1.keyboard.down('ArrowRight');
  await sleep(120);
  const x1 = await p1.evaluate(() => window.__game.G.player.x);
  await sleep(500);
  const x2 = await p1.evaluate(() => window.__game.G.player.x);
  await p1.keyboard.up('ArrowRight');
  check('휘두르는 동안은 제자리', Math.abs(x1 - x0) < 0.5, `${x0.toFixed(1)}→${x1.toFixed(1)}`);
  check('스윙이 끝나면 다시 걸음', x2 - x1 > 8, `${x1.toFixed(1)}→${x2.toFixed(1)}`);
}

// ── 4. 친구 화면에 바로 반영 ───────────────────
{
  const { page: p2 } = await open();
  await enter(p2, '지은', code);
  await sleep(800);
  const o = await standAbove(p1, 'stone');
  check('친구 화면에도 처음엔 돌이 있음', await has(p2, o.gx, o.gy));
  const t0 = Date.now();
  await p1.evaluate(() => window.__game.useTool());
  await p2.waitForFunction(([gx, gy]) => !window.__game.OBS.has(gx + ',' + gy), [o.gx, o.gy], { timeout: 6000 }).catch(() => {});
  const ms = Date.now() - t0;
  check('친구 화면에서도 바로 사라짐 (15초 폴링 아님)', !(await has(p2, o.gx, o.gy)) && ms < 3000, `${ms}ms`);
}

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
await browser.close();
if (passed !== results.length) process.exit(1);
