// 포근한 마을 v20 1단계 — 화각·휠 도구 전환·커서 조준·배율 E2E
//  ① 화면 크기별 기본 줌(1440×860→4 · 1280×800→3 · 아이폰 가로 844×390→2)과 2~4 경계
//  ② Ctrl+휠 · +/- 키 · 0(기본값) 줌
//  ③ 마우스 휠로 핫바 8칸 순환(아래=오른쪽, 위=왼쪽) · 50단위 누적 · 100ms 스로틀
//  ④ 채팅 입력 중 · 모달 열림 · Ctrl+휠에서는 도구가 바뀌지 않음
//  ⑤ PC 커서가 가리키는 칸(G.hover) 추적
//  ⑥ 배율 사다리(나무 124 · 집 152 · 회관 150 · 이웃집 128 · 분수 80 · 작물 44)와 캐릭터 시트 64×80 불변
//  ⑦ 농장 장식 나무 14그루가 벌목 가능한 장애물로 통일
// 사용: sh tests/run-v17.sh tests/v20-controls.mjs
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

async function open(viewport = { width: 1440, height: 860 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', '줌검수');
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 15000 });
  await sleep(500);
  return { ctx, page };
}
const zoom = (page) => page.evaluate(() => window.__game.zoom);
const tool = (page) => page.evaluate(() => window.__game.G.tool);
const at = (page, x, y) => page.evaluate(([x, y]) => window.__game.teleportTile(x, y), [x, y]);
const key = (page, type, k, code) => page.evaluate(([type, k, code]) => {
  window.dispatchEvent(new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true }));
}, [type, k, code]);

// ── ① 기본 줌: 1440×860 → 4 (22.5×13.4칸) ──────────────
const { ctx: c1, page: p1 } = await open({ width: 1440, height: 860 });
{
  const z = await zoom(p1);
  const tiles = await p1.evaluate(() => ({ w: window.innerWidth / (16 * window.__game.zoom), h: window.innerHeight / (16 * window.__game.zoom) }));
  check('① 1440×860 기본 줌 4', z === 4, `zoom=${z} · ${tiles.w.toFixed(1)}×${tiles.h.toFixed(1)}칸`);
  check('① 가로 24칸·세로 12~14칸 목표 근접', tiles.w >= 22 && tiles.w <= 25 && tiles.h >= 12 && tiles.h <= 14.5, `${tiles.w.toFixed(1)}×${tiles.h.toFixed(1)}`);
  await at(p1, 18, 20);
  await sleep(300);
}

// ── ② 줌: Ctrl+휠 · -/+ 키 · 0 ─────────────────────────
{
  await p1.mouse.move(700, 420);
  await p1.keyboard.down('Control');
  await p1.mouse.wheel(0, 120);          // 아래로 = 축소
  await p1.keyboard.up('Control');
  await sleep(200);
  const z3 = await zoom(p1);
  check('② Ctrl+휠 아래 → 줌 3', z3 === 3, `zoom=${z3}`);
  check('② Ctrl+휠은 도구를 바꾸지 않음', (await tool(p1)) === 'hoe', await tool(p1));

  await p1.keyboard.down('Control');
  await p1.mouse.wheel(0, -120);         // 위로 = 확대
  await p1.keyboard.up('Control');
  await sleep(200);
  check('② Ctrl+휠 위 → 줌 4', (await zoom(p1)) === 4);

  await p1.keyboard.down('Control');
  await p1.mouse.wheel(0, -120);         // 상한 4에서 더 확대 없음
  await p1.keyboard.up('Control');
  await sleep(200);
  check('② 줌 상한 4', (await zoom(p1)) === 4);

  await key(p1, 'keydown', '-', 'Minus'); await sleep(150);
  check('② - 키 → 줌 3', (await zoom(p1)) === 3);
  await key(p1, 'keydown', '-', 'Minus'); await sleep(150);
  await key(p1, 'keydown', '-', 'Minus'); await sleep(150);
  check('② 줌 하한 2', (await zoom(p1)) === 2, `zoom=${await zoom(p1)}`);
  await key(p1, 'keydown', '=', 'Equal'); await sleep(150);
  check('② + 키 → 줌 3', (await zoom(p1)) === 3);
  await key(p1, 'keydown', '0', 'Digit0'); await sleep(150);
  check('② 0 키 → 기본값 4 로 복귀', (await zoom(p1)) === 4, `zoom=${await zoom(p1)}`);
}

// ── ③ 휠 도구 전환 ─────────────────────────────────────
{
  await p1.mouse.move(700, 420);
  const order = await p1.evaluate(() => Object.keys(window.__game.OBJS ? {} : {}));
  await p1.evaluate(() => window.__game.setTool('hoe'));
  await p1.mouse.wheel(0, 120);          // 아래 = 오른쪽(다음)
  await sleep(160);
  check('③ 휠 아래 → 다음 도구(물)', (await tool(p1)) === 'water', await tool(p1));
  await p1.mouse.wheel(0, -120);         // 위 = 왼쪽(이전)
  await sleep(160);
  check('③ 휠 위 → 이전 도구(괭이)', (await tool(p1)) === 'hoe', await tool(p1));

  // 50단위 미만은 무시
  await p1.mouse.wheel(0, 20);
  await sleep(140);
  check('③ 20단위만 굴리면 그대로', (await tool(p1)) === 'hoe', await tool(p1));

  // 8칸 순환: 아래로 8번 → 다시 괭이
  const seen = [];
  for (let i = 0; i < 8; i++) {
    await p1.mouse.wheel(0, 120);
    await sleep(150);
    seen.push(await tool(p1));
  }
  check('③ 8칸 순환', seen[0] === 'water' && seen[7] === 'hoe' && new Set(seen).size === 8, seen.join('→'));

  // 스로틀: 같은 순간에 두 번 굴려도 한 칸만
  await p1.evaluate(() => window.__game.setTool('hoe'));
  await p1.evaluate(() => {
    const c = document.querySelector('#game');
    for (let i = 0; i < 2; i++) c.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
  });
  await sleep(160);
  check('③ 100ms 안 두 번은 한 칸만', (await tool(p1)) === 'water', await tool(p1));
  await p1.evaluate(() => window.__game.setTool('hoe'));
}

// ── ④ 가드: 채팅 · 모달 ────────────────────────────────
{
  await p1.click('#chat-fab');
  await sleep(150);
  await p1.mouse.move(700, 300);
  await p1.mouse.wheel(0, 120);
  await sleep(160);
  check('④ 채팅창이 열려 있으면 휠 무시', (await tool(p1)) === 'hoe', await tool(p1));
  await p1.click('#chat-close');
  await sleep(120);

  await p1.click('#help-btn');
  await sleep(200);
  await p1.mouse.wheel(0, 120);
  await sleep(160);
  const t = await tool(p1);
  check('④ 모달이 열려 있으면 휠 무시', t === 'hoe', t);
  await p1.keyboard.press('Escape');
  await sleep(150);
}

// ── ⑤ 커서 조준 ────────────────────────────────────────
{
  await at(p1, 18, 20);
  await sleep(300);
  const before = await p1.evaluate(() => ({ ...window.__game.G.hover }));
  await p1.mouse.move(820, 500);
  await sleep(120);
  const after = await p1.evaluate(() => ({ ...window.__game.G.hover }));
  check('⑤ 마우스를 움직이면 가리키는 칸이 바뀜', after.on && (after.gx !== before.gx || after.gy !== before.gy), `${before.gx},${before.gy} → ${after.gx},${after.gy}`);
  const want = await p1.evaluate(() => {
    const r = document.querySelector('#game').getBoundingClientRect();
    const w = window.__game.toScreen ? null : null;
    const g = window.__game.G;
    const cam = window.__game.camDev;
    const z = window.__game.zoom, dpr = Math.min(2, window.devicePixelRatio || 1);
    const wx = (820 * dpr + cam.x) / (z * dpr), wy = (500 * dpr + cam.y) / (z * dpr);
    return { gx: Math.floor(wx / 16), gy: Math.floor(wy / 16) };
  });
  check('⑤ 가리키는 칸이 마우스 월드 좌표와 일치', Math.abs(after.gx - want.gx) <= 1 && Math.abs(after.gy - want.gy) <= 1, `${after.gx},${after.gy} vs ${want.gx},${want.gy}`);
}

// ── ⑥ 배율 사다리 · 캐릭터 불변 ────────────────────────
{
  const sizes = await p1.evaluate(() => {
    const o = window.__game.OBJS;
    const crop = window.__game.CROP_ART.turnip[3];
    return {
      tree: [o.tree.width, o.tree.height],
      blossom: [o.blossom.width, o.blossom.height],
      house: [o.houseRed.width, o.houseRed.height],
      shop: [o.shop.width, o.shop.height],
      hall: [o.hall.width, o.hall.height],
      npcHouse: [o.npcHouse.width, o.npcHouse.height],
      fountain: [o.fountain.width, o.fountain.height],
      crop: [crop.width, crop.height],
      char: window.__game.charSize,
    };
  });
  check('⑥ 나무 124px(캐릭터 52 의 2.4배)', sizes.tree[1] === 124, `나무 ${sizes.tree.join('×')}`);
  check('⑥ 벚나무 124px', sizes.blossom[1] === 124, sizes.blossom.join('×'));
  check('⑥ 집·상점 152px(2.9배)', sizes.house[1] === 152 && sizes.shop[1] === 152, `${sizes.house.join('×')} / ${sizes.shop.join('×')}`);
  check('⑥ 회관 150px · 이웃집 128px', sizes.hall[1] === 150 && sizes.npcHouse[1] === 128, `${sizes.hall.join('×')} / ${sizes.npcHouse.join('×')}`);
  check('⑥ 분수 80px', sizes.fountain[1] === 80, sizes.fountain.join('×'));
  check('⑥ 다 자란 작물 44px', sizes.crop[1] === 44, sizes.crop.join('×'));
  check('⑥ 캐릭터 시트 64×80 그대로', sizes.char.w === 64 && sizes.char.h === 80, `${sizes.char.w}×${sizes.char.h}`);
  const codePath = await p1.evaluate(() => typeof window.__game.CHARS.boy === 'object' && window.__game.CHARS.boy.down.length === 4);
  check('⑥ 캐릭터는 시트 한 경로(4프레임)', codePath);
}

// ── ⑦ 장식 나무 통일 ───────────────────────────────────
{
  const trees = await p1.evaluate(() => {
    const objs = window.__game.cfg.maps.farm.objects.filter((o) => o.type === 'tree');
    const obs = [...window.__game.OBS.entries()].filter(([, k]) => k === 'tree');
    return { objs: objs.length, obs: obs.length };
  });
  check('⑦ 농장 지도 장식물에는 나무가 없음', trees.objs === 0, `objects tree ${trees.objs}`);
  check('⑦ 농장 나무는 모두 벌목 가능한 장애물', trees.obs >= 14, `obstacle tree ${trees.obs}그루`);
}

// ── ① 다른 화면 크기 ───────────────────────────────────
{
  const { ctx, page } = await open({ width: 1280, height: 800 });
  check('① 1280×800 기본 줌 3', (await zoom(page)) === 3, `zoom=${await zoom(page)}`);
  await ctx.close();
  const m = await open({ width: 844, height: 390 });
  const z = await zoom(m.page);
  const tiles = await m.page.evaluate(() => ({ w: window.innerWidth / (16 * window.__game.zoom), h: window.innerHeight / (16 * window.__game.zoom) }));
  check('① 아이폰 가로 844×390 기본 줌 2', z === 2, `zoom=${z} · ${tiles.w.toFixed(1)}×${tiles.h.toFixed(1)}칸`);
  check('① 아이폰 가로에서 세로 12칸 이상', tiles.h >= 11.5, `${tiles.h.toFixed(1)}칸`);
  await m.ctx.close();
}

check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));

await c1.close();
await browser.close();

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} 통과`);
if (bad.length) {
  console.log('실패:', bad.map((b) => b.name).join(' / '));
  process.exit(1);
}
