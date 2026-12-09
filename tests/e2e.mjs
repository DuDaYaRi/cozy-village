// 포근한 마을 v12 — 브라우저 E2E (도구 스윙 연출 · 범위 하이라이트 · 도구 강화 · 농사 스킬 · 아침 정산 · 모바일 가로)
// 사용: sh tests/run-local.sh tests/e2e.mjs
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || new URL('./shots/e2e', import.meta.url).pathname;
fs.mkdirSync(SHOT, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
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
async function open(state) {
  const ctx = await browser.newContext(state);
  const page = await ctx.newPage();
  watch(page, state.viewport.width > 900 ? 'desktop' : 'mobile');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  return { ctx, page };
}
async function enter(page, name) {
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
  await page.waitForTimeout(500);
}
const shot = (page, name) => page.screenshot({ path: `${SHOT}/${name}.png` });

// ── 1. 데스크톱 입장 ────────────────────────────
const { ctx: c1, page: p1 } = await open({ viewport: { width: 1440, height: 900 } });
await enter(p1, '유준');
const base = await p1.evaluate(() => ({
  code: window.__game.state.village.code,
  tools: window.__game.state.me.tools,
  farm: window.__game.state.me.farming,
  action: !!window.__game.chars.boy.action,
}));
check('데스크톱 입장 · 도구/스킬 상태', !!base.tools && base.tools.hoe === 0, JSON.stringify(base.tools));
check('v12 액션 시트 로드', base.action === true);

const art = await p1.evaluate(() => {
  const g = window.__game;
  const set = g.chars.boy;
  const act = set.action;
  if (!act) return { ok: false };
  const pixel = (cv, x, y) => cv.getContext('2d').getImageData(x, y, 1, 1).data.join(',');
  let mirrorOk = true;
  let diffFrames = 0;
  for (const d of ['down', 'up', 'left', 'right']) {
    if (!act[d] || act[d].length !== 3) return { ok: false, dir: d };
  }
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 80; j++) {
      const a = act.left[1].getContext('2d').getImageData(i, j, 1, 1).data;
      const b = act.right[1].getContext('2d').getImageData(63 - i, j, 1, 1).data;
      if (a[3] !== b[3] || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) { mirrorOk = false; break; }
    }
    if (!mirrorOk) break;
  }
  const a0 = act.down[0].getContext('2d').getImageData(0, 0, 64, 80).data;
  const a1 = act.down[1].getContext('2d').getImageData(0, 0, 64, 80).data;
  const a2 = act.down[2].getContext('2d').getImageData(0, 0, 64, 80).data;
  let d01 = 0, d12 = 0;
  for (let i = 0; i < a0.length; i += 4) {
    if (a0[i] !== a1[i] || a0[i + 3] !== a1[i + 3]) d01++;
    if (a1[i] !== a2[i] || a1[i + 3] !== a2[i + 3]) d12++;
  }
  return { ok: true, mirrorOk, d01, d12 };
});
check('액션 시트 3방향×3프레임 + 우측 반전', art.ok && art.mirrorOk, JSON.stringify(art));
check('준비·휘두름·마무리 프레임이 서로 다름', art.d01 > 40 && art.d12 > 40, `차이 ${art.d01} / ${art.d12}`);

// ── 2. 스윙 모션 · 파편 ─────────────────────────
const swing = await p1.evaluate(async () => {
  const g = window.__game;
  // 농장에서 갈 수 있는 빈 칸으로 이동
  g.teleportTile(20, 22);
  g.face('down');
  g.setTool('hoe');
  await g.refresh();
  const before = g.state.plots.length;
  g.useTool();
  const mid = { active: g.swing.active, dir: g.swing.dir, tool: g.swing.tool };
  await new Promise((r) => setTimeout(r, 700));
  return { mid, before, after: g.state.plots.length, fx: g.fx, prog: g.swing.prog };
});
check('A/스페이스로 스윙 시작 (도구·방향 기록)', swing.mid.active && swing.mid.tool === 'hoe' && swing.mid.dir === 'down', JSON.stringify(swing.mid));
check('스윙이 끝나면 밭이 생김', swing.after > swing.before, `${swing.before} → ${swing.after}`);

// 4방향 × 3시점 스윙 컷
const dirs = ['down', 'up', 'left', 'right'];
const crops = [];
for (const d of dirs) {
  for (const prog of [0.18, 0.55, 0.86]) {
    await p1.evaluate(([dir, p]) => window.__game.setSwing('hoe', dir, p, true), [d, prog]);
    await p1.waitForTimeout(120);
    const box = await p1.evaluate(() => {
      const g = window.__game;
      const r = document.getElementById('game').getBoundingClientRect();
      const zoom = g.zoom;
      return { x: Math.round(r.width / 2 - 70 * zoom), y: Math.round(r.height / 2 - 62 * zoom), width: Math.round(140 * zoom), height: Math.round(124 * zoom) };
    });
    const f = `${SHOT}/_crop-${d}-${Math.round(prog * 100)}.png`;
    await p1.screenshot({ path: f, clip: box });
    crops.push(f);
  }
}
await p1.evaluate(() => window.__game.clearSwing());
check('4방향 × 3시점 스윙 컷 저장', crops.length === 12, `${crops.length}컷`);

// ── 3. 범위 하이라이트 (1 → 3 → 5 → 9칸) ─────────
const area = await p1.evaluate(async () => {
  const g = window.__game;
  const out = [];
  const measure = () => {
    const tg = g.targetTile();
    const shape = g.areaShape('hoe');
    return { lv: g.toolLevel('hoe'), shape, n: g.areaTiles(shape, tg.gx, tg.gy, g.G.player.dir).length };
  };
  g.setTool('hoe');
  g.face('down');
  out.push(measure());
  const grantCoins = async (n) => { await g.act('grant', { coins: n }); };
  for (const lv of [1, 2, 3]) {
    await grantCoins(5000);
    await g.upgrade('hoe');
    await g.refresh();
    out.push(measure());
  }
  return out;
});
check('하이라이트 1칸 (기본)', area[0].n === 1 && area[0].shape === 'single', JSON.stringify(area[0]));
check('하이라이트 3칸 (구리)', area[1].n === 3 && area[1].shape === 'line3', JSON.stringify(area[1]));
check('하이라이트 5칸 (철)', area[2].n === 5 && area[2].shape === 'line5', JSON.stringify(area[2]));
check('하이라이트 9칸 (금)', area[3].n === 9 && area[3].shape === 'square9', JSON.stringify(area[3]));

// 하이라이트 픽셀이 실제로 그려지는지 (노란 기운 픽셀 수)
async function highlightPixels(page) {
  return page.evaluate(() => {
    const g = window.__game;
    const cv = document.getElementById('game');
    const c2 = cv.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    const cam = g.cam;
    const tg = g.targetTile();
    const shape = g.areaShape('hoe');
    const tiles = g.areaTiles(shape, tg.gx, tg.gy, g.G.player.dir);
    const xs = tiles.map((t) => t.gx), ys = tiles.map((t) => t.gy);
    const x0 = (Math.min(...xs) * 16 - cam.x) * g.zoom * dpr;
    const y0 = (Math.min(...ys) * 16 - cam.y) * g.zoom * dpr;
    const w = (Math.max(...xs) - Math.min(...xs) + 1) * 16 * g.zoom * dpr;
    const h = (Math.max(...ys) - Math.min(...ys) + 1) * 16 * g.zoom * dpr;
    const data = c2.getImageData(Math.max(0, x0), Math.max(0, y0), Math.min(w, cv.width), Math.min(h, cv.height)).data;
    let yellow = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 200 && data[i + 1] > 170 && data[i + 2] < 150) yellow++;
    }
    return { yellow, area: w * h, vw: r.width };
  });
}
await p1.evaluate(() => { window.__game.teleportTile(20, 22); window.__game.face('down'); window.__game.setTool('hoe'); });
await p1.waitForTimeout(300);
const hl9 = await highlightPixels(p1);
check('9칸 조준 하이라이트가 화면에 그려짐', hl9.yellow > 300, `노란 픽셀 ${hl9.yellow}`);
await shot(p1, '12-highlight-9');

// ── 4. 도구 강화 상점 ────────────────────────────
await p1.evaluate(() => { window.__game.openShop('tools'); });
await p1.waitForTimeout(250);
const shop = await p1.evaluate(() => {
  const rows = [...document.querySelectorAll('#modal-body .tool-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return {
    tabs: [...document.querySelectorAll('.shop-tabs button')].map((b) => b.textContent.trim()),
    active: document.querySelector('.shop-tabs button.on')?.textContent.trim(),
    rows, count: rows.length,
    coins: document.querySelector('#modal-body b')?.textContent,
  };
});
check('상점에 도구 강화 탭', shop.tabs.length === 2 && /도구 강화/.test(shop.tabs[1]), JSON.stringify(shop.tabs));
// v17: 도구 강화 탭 맨 아래에 절임통 줄이 하나 더 붙습니다(회관 3단계 전엔 잠김).
check('강화 탭에 괭이·물뿌리개 (+ v17 절임통)', shop.count === 3 && /괭이/.test(shop.rows[0]) && /물뿌리개/.test(shop.rows[1]) && /절임통/.test(shop.rows[2]), JSON.stringify(shop.rows));
check('현재 등급·다음 효과·필요 동화 표시', /기본/.test(shop.rows[1]) && /기력/.test(shop.rows[1]) && /1,200 G/.test(shop.rows[1]), shop.rows[1].slice(0, 90));
await shot(p1, '13-shop-tools');

// 물뿌리개 강화 → 배너
const upg = await p1.evaluate(async () => {
  const g = window.__game;
  document.querySelector('[data-upgrade="water"]')?.click();
  await new Promise((r) => setTimeout(r, 700));
  const el = document.getElementById('levelup');
  return {
    water: g.state.me.tools.water,
    banner: !el.hidden, bannerText: el.textContent,
    chipAfter: document.getElementById('tool-chip')?.textContent,
    cost: g.state.me.staminaCost.water,
  };
});
check('물뿌리개 구리 강화 성공', upg.water === 1, String(upg.water));
check('강화 축하 배너 표시', upg.banner && /강화/.test(upg.bannerText), upg.bannerText);
await shot(p1, '14-upgrade-banner');
await p1.evaluate(() => document.querySelector('#modal [data-close]')?.click());

// ── 5. 3칸 갈기 · 3칸 물주기 ─────────────────────
const multi = await p1.evaluate(async () => {
  const g = window.__game;
  await g.refresh();
  g.teleportTile(20, 26);
  g.face('down');
  g.setTool('hoe');
  const before = g.state.plots.length;
  g.useTool();
  await new Promise((r) => setTimeout(r, 800));
  const tilledPlots = g.state.plots.length - before;
  // 심고 물 주기 — 물뿌리개가 닿는 3칸에 직접 심습니다
  const tg = g.targetTile();
  const wet = g.areaTiles(g.areaShape('water'), tg.gx, tg.gy, 'down');
  const seeds = wet.filter((t) => g.state.plots.some((p) => p.gx === t.gx && p.gy === t.gy && !p.item));
  for (const t of seeds) await g.act('plant', { gx: t.gx, gy: t.gy, seed: 'seed-turnip' });
  await g.refresh();
  g.setTool('water');
  g.teleportTile(20, 26);
  g.face('down');
  const beforeWater = g.state.plots.filter((p) => p.watered).length;
  g.useTool();
  await new Promise((r) => setTimeout(r, 900));
  const watered = g.state.plots.filter((p) => p.watered).length - beforeWater;
  return { tilledPlots, watered };
});
check('철/금 괭이 한 번에 여러 칸 갈기', multi.tilledPlots >= 3, `${multi.tilledPlots}칸`);
check('구리 물뿌리개 한 번에 3칸 물주기', multi.watered >= 2, `${multi.watered}칸`);
await shot(p1, '15-multi-water');

// ── 6. 농사 스킬 HUD · 레벨업 ─────────────────────
const skill = await p1.evaluate(() => ({
  chip: document.getElementById('farm-chip')?.textContent.replace(/\s+/g, ' ').trim(),
  hidden: document.getElementById('farm-chip')?.hidden,
  fill: document.getElementById('farm-xp-fill')?.style.width,
  level: window.__game.state.me.farming.level,
}));
check('상단에 농사 레벨 칩', !skill.hidden && /Lv\./.test(skill.chip || ''), skill.chip);

const levelUp = await p1.evaluate(async () => {
  const g = window.__game;
  let seen = false;
  for (let i = 0; i < 24 && !seen; i++) {
    await g.act('grant', { stamina: 1 });
    const gx = 8 + (i % 10);
    const gy = 14 + Math.floor(i / 10) * 2;
    const r = await g.act('till', { gx, gy, dir: 'down' });
    await new Promise((res) => setTimeout(res, 60));
    if (r?.ok || g.state.me.farming.level >= 1) seen = seen || g.state.me.farming.level >= 1;
    if (g.state.me.farming.level >= 1) seen = true;
  }
  await g.refresh();
  const el = document.getElementById('levelup');
  return { seen, level: g.state.me.farming.level, pct: g.state.me.farming.pct, banner: !el.hidden, text: el.textContent, fill: document.getElementById('farm-xp-fill')?.style.width };
});
check('농사 XP 로 레벨업', levelUp.seen && levelUp.level >= 1, `Lv.${levelUp.level}`);
// XP 가 레벨 경계(40 등)에 딱 맞으면 0% 가 맞는 값이라, 상태의 진행도와 같은지 봅니다.
check('레벨업 배너 + XP 바 갱신', levelUp.banner && levelUp.fill === `${levelUp.pct}%`, `${levelUp.fill} (상태 ${levelUp.pct}%)`);

// ── 7. 아침 정산 모달 ────────────────────────────
const morning = await p1.evaluate(async () => {
  const g = window.__game;
  await g.act('grant', { item: 'turnip', qty: 6 });
  await g.act('grant', { item: 'wood', qty: 4 });
  await g.act('grant', { item: 'stone', qty: 3 });
  await g.act('ship', { item: 'turnip', qty: 6 });
  await g.act('ship', { item: 'wood', qty: 4 });
  await g.act('ship', { item: 'stone', qty: 3 });
  await g.refresh();
  g.joinHouse(g.state.me.slot);
  await new Promise((r) => setTimeout(r, 250));
  await g.sleep();
  await new Promise((r) => setTimeout(r, 1800));
  const rows = [...document.querySelectorAll('#morning-body .m-row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  const total = document.getElementById('m-count')?.textContent;
  const rep = g.state.report;
  const box = document.querySelector('#morning .morning').getBoundingClientRect();
  const okBtn = document.getElementById('morning-ok').getBoundingClientRect();
  return {
    open: !document.getElementById('morning').hidden,
    rows, total, repTotal: rep?.total,
    body: document.getElementById('morning-body').textContent.replace(/\s+/g, ' ').trim(),
    fits: box.top >= -1 && box.bottom <= innerHeight + 1,
    scroll: document.querySelector('#morning .morning').scrollHeight,
    client: document.querySelector('#morning .morning').clientHeight,
    okVisible: okBtn.top >= 0 && okBtn.bottom <= innerHeight,
  };
});
const expected = 6 * 42 + 4 * 5 + 3 * 6;
check('아침 정산 모달 열림', morning.open);
const rowBlob = morning.rows.join(' | ');
check('품목별 줄 (아이콘·수량·단가·소계)', morning.rows.length === 3 &&
  /순무42 G × 6 252 G/.test(rowBlob) && /나뭇가지5 G × 4 20 G/.test(rowBlob) && /돌멩이6 G × 3 18 G/.test(rowBlob),
  rowBlob);
check('총액 카운트업 끝값 = 정산 합계', Number((morning.total || '0').replace(/,/g, '')) === morning.repTotal && morning.repTotal === expected,
  `${morning.total} / ${morning.repTotal} (기대 ${expected})`);
check('어제의 요약 한 줄', /출하해|넣어 둔 게 없/.test(morning.body), morning.body.slice(-70));
check('모달이 화면 안에 (스크롤 꼬임 없음)', morning.fits && morning.scroll <= morning.client + 2, `h ${morning.scroll}/${morning.client}`);
await shot(p1, '16-morning-settlement');
await p1.evaluate(() => document.getElementById('morning-ok').click());

// ── 8. 모바일 가로 모드 ──────────────────────────
const { ctx: c2, page: pm } = await open({
  viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true,
  deviceScaleFactor: 2, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
await enter(pm, '유준');
await pm.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(20, 24);
  g.face('down');
  g.setTool('hoe');
  await g.act('grant', { coins: 5000 });
  await g.act('grant', { coins: 5000 });
  await g.act('grant', { coins: 5000 });
  await g.upgrade('hoe');
  await g.upgrade('hoe');
  await g.upgrade('hoe');
  await g.refresh();
});
await pm.waitForTimeout(400);
const layout = await pm.evaluate(() => {
  const box = (sel) => {
    const e = document.querySelector(sel);
    if (!e || !e.offsetParent) return null;
    const r = e.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  return {
    vw: innerWidth, vh: innerHeight,
    top: box('.topbar'), stam: box('.stamina-wrap'), coins: box('.coins'),
    farm: box('#farm-chip'),
    joy: box('#joystick'), act: box('#action-btn'),
    hotbar: box('#hotbar'), slots: document.querySelectorAll('#hotbar .slot').length,
    rotate: !document.getElementById('rotate-hint').hidden,
    chip: document.getElementById('tool-chip')?.textContent,
  };
});
check('가로 모드: 세로 안내 없음', !layout.rotate);
check('가로 모드: 상단 한 줄 (스킬 칩 포함)', layout.top.h <= 48 && layout.farm.y + layout.farm.h <= 50,
  `top ${layout.top.h}px · farm y ${layout.farm.y}+${layout.farm.h}`);
check('가로 모드: 농사 칩이 시계 옆에 보임', !!layout.farm && layout.farm.w > 30 && layout.farm.x < layout.vw * 0.6,
  JSON.stringify(layout.farm));
check('가로 모드: 조이스틱·A 버튼·핫바 유지 (v17 낚싯대 포함 8칸)', !!layout.joy && !!layout.act && layout.slots === 8, `${layout.slots}칸`);
check('가로 모드: 강화 등급이 도구 칩에 표시', /금/.test(layout.chip || ''), layout.chip);
await shot(pm, '17-mobile-landscape');

// 모바일에서 스윙 + 9칸 하이라이트
await pm.evaluate(() => window.__game.setSwing('hoe', 'down', 0.6, true));
await pm.waitForTimeout(150);
await shot(pm, '18-mobile-swing');
await pm.evaluate(() => window.__game.clearSwing());

// 모바일 아침 정산 (한 명만 접속 → 바로 다음 날)
const mm = await pm.evaluate(async () => {
  const g = window.__game;
  await g.act('grant', { item: 'turnip', qty: 8 });
  await g.act('grant', { item: 'potato', qty: 5 });
  await g.act('grant', { item: 'strawberry', qty: 4 });
  await g.act('grant', { item: 'corn', qty: 3 });
  await g.act('ship', { item: 'turnip', qty: 8 });
  await g.act('ship', { item: 'potato', qty: 5 });
  await g.act('ship', { item: 'strawberry', qty: 4 });
  await g.act('ship', { item: 'corn', qty: 3 });
  await g.refresh();
  g.joinHouse(g.state.me.slot);
  await new Promise((r) => setTimeout(r, 250));
  await g.sleep();
  await new Promise((r) => setTimeout(r, 1900));
  const m = document.querySelector('#morning .morning');
  const r = m.getBoundingClientRect();
  const ok = document.getElementById('morning-ok').getBoundingClientRect();
  const rowH = [...document.querySelectorAll('#morning-body .m-row')].map((e) => Math.round(e.getBoundingClientRect().height));
  return {
    open: !document.getElementById('morning').hidden,
    rows: rowH.length,
    top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight,
    scroll: m.scrollHeight, client: m.clientHeight,
    okVisible: ok.top >= 0 && ok.bottom <= innerHeight,
    total: document.getElementById('m-count')?.textContent,
  };
});
check('모바일 가로: 아침 정산 4줄 표시', mm.open && mm.rows === 4, `${mm.rows}줄`);
check('모바일 가로: 모달이 화면 안에 꽉 차게', mm.top >= -1 && mm.bottom <= mm.vh + 1 && mm.okVisible,
  `top ${mm.top} · bottom ${mm.bottom} / vh ${mm.vh}`);
check('모바일 가로: 스크롤 꼬임 없음', mm.scroll <= mm.client + 2, `${mm.scroll}/${mm.client}`);
await shot(pm, '19-mobile-morning');

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
await browser.close();
if (passed !== results.length) process.exit(1);
