// 포근한 마을 v20 2단계 E2E — 구조물 뒤 캐릭터 반투명 · 지도 위쪽 여백 · 첫날 목표 HUD · 상점 돌/나무 · 새 채집 소품
// 사용: sh tests/run-v17.sh tests/v20-stage2-e2e.mjs
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.OUT || '';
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
  await page.fill('#name-input', '검수2');
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 20000 });
  await sleep(600);
  return { ctx, page };
}
const at = (page, gx, gy) => page.evaluate(([x, y]) => window.__game.teleportTile(x, y), [gx, gy]);
const occl = (page) => page.evaluate(() => window.__game.occl());

console.log('v20 2단계 E2E');
const { ctx, page } = await open();

// ── ① 집 뒤로 들어가면 집이 비칩니다 ───────────────────
{
  await at(page, 7, 7);            // 집(5,3,6×5) 발밑 y=128 뒤
  await sleep(420);
  const list = await occl(page);
  const house = list.find((o) => o.key === 'obj:house:5:3');
  check('① 집 뒤에 서면 집이 반투명(0.45~0.55)', !!house && house.a >= 0.45 && house.a <= 0.55, JSON.stringify(list.slice(0, 4)));
  await at(page, 7, 10);           // 집 앞(문 아래)
  await sleep(420);
  const list2 = await occl(page);
  check('① 집 앞으로 나오면 다시 불투명', !list2.some((o) => o.key === 'obj:house:5:3'), JSON.stringify(list2.slice(0, 4)));
}

// ── ② 마을: 회관·나무 ─────────────────────────────────
{
  await page.evaluate(() => window.__game.scene('village'));
  await at(page, 19, 3);           // 회관(16,4,7×5 — v22) 뒤
  await sleep(450);
  const list = await occl(page);
  const hall = list.find((o) => o.key === 'obj:hall:16:4');
  check('② 회관 뒤에 서면 회관이 반투명', !!hall && hall.a >= 0.45 && hall.a <= 0.55, JSON.stringify(list.slice(0, 4)));
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-hall-behind.png` });

  // 마을 나무 하나 뒤로 — 나무 좌표는 설정에서 찾습니다
  const tree = await page.evaluate(() => {
    const o = window.__game.cfg.maps.village.objects.find((x) => x.type === 'tree' && x.y > 6 && x.y < 28);
    return o ? { x: o.x, y: o.y } : null;
  });
  if (tree) {
    await at(page, tree.x, tree.y - 1);
    await sleep(450);
    const l2 = await occl(page);
    const t = l2.find((o) => o.key === `obj:tree:${tree.x}:${tree.y}`);
    check('② 마을 나무 뒤에서도 나무가 비침', !!t && t.a >= 0.45 && t.a <= 0.55, t ? `${t.key} a=${t.a}` : JSON.stringify(l2.slice(0, 5)));
  } else {
    check('② 마을 나무 뒤에서도 나무가 비침', false, '마을 나무를 찾지 못함');
  }

  // ── ③ 지도 위쪽 여백 — 회관 문 앞에서 지붕이 화면 안에 ──
  await at(page, 19, 9);
  await sleep(900);
  const cam = await page.evaluate(() => ({ y: window.__game.cam.y, look: window.__game.camLook, boxes: window.__game.occlBoxes }));
  const hallBox = cam.boxes.find((b) => b.key === 'obj:hall:16:4');
  check('③ 회관 문 앞에서 카메라가 위로 올라감', cam.y < 0 && cam.look > 0, `cam.y=${cam.y.toFixed(1)} look=${cam.look.toFixed(1)}`);
  check('③ 회관 지붕 꼭대기가 화면 안', !!hallBox && cam.y <= hallBox.t + 1, hallBox ? `roof=${hallBox.t.toFixed(1)} cam=${cam.y.toFixed(1)}` : 'no box');
  check('③ 카메라가 지도 위 여백을 벗어나지 않음', cam.y >= -96.5, String(cam.y));
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-hall-roof.png` });
}

// ── ④ 첫날 목표 HUD ────────────────────────────────────
{
  const goals = await page.evaluate(() => window.__game.goals);
  check('④ 첫날 목표 HUD가 보임', !goals.hidden && goals.items.length === 4, `${goals.title} · ${goals.items.map((g) => g.text).join(' / ')}`);
  check('④ 목표 문구가 한국어로 읽힘', goals.items.every((g) => /[가-힣]/.test(g.text)));
  const box = await page.evaluate(() => {
    const el = document.getElementById('goals');
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
  });
  check('④ HUD가 화면 왼쪽 위, 절반을 넘지 않음', box.x >= 0 && box.y >= 0 && box.w < box.vw * 0.5 && box.h < box.vh * 0.6,
    `${Math.round(box.w)}×${Math.round(box.h)} @${Math.round(box.x)},${Math.round(box.y)}`);
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-goals.png` });
}

// ── ⑤ 상점: 돌·나무 판매 ───────────────────────────────
{
  await page.evaluate(() => window.__game.openShop('goods'));
  await sleep(300);
  const shop = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#modal-body .row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
    return { rows, html: document.getElementById('modal-body').innerText };
  });
  const stoneRow = shop.rows.find((t) => t.includes('돌멩이'));
  const woodRow = shop.rows.find((t) => t.includes('나뭇가지'));
  check('⑤ 상점에 돌멩이 12 G', !!stoneRow && stoneRow.includes('12 G'), stoneRow || '');
  check('⑤ 상점에 나뭇가지 10 G', !!woodRow && woodRow.includes('10 G'), woodRow || '');
  check('⑤ 사서 되팔면 손해라는 안내', shop.html.includes('되팔면 손해'));
  if (OUT) await page.screenshot({ path: `${OUT}/e2e-shop-stone.png` });
  await page.evaluate(() => document.getElementById('modal').hidden = true);
}

// ── ⑥ 새 채집 소품 그림 ────────────────────────────────
{
  const sprites = await page.evaluate(() => {
    const s = window.__game.OBJS;
    return { sapling: s.sapling ? [s.sapling.width, s.sapling.height] : null, berry: s.berryBush ? [s.berryBush.width, s.berryBush.height] : null };
  });
  check('⑥ 묘목 그림 로드(26×38)', !!sprites.sapling && sprites.sapling[0] === 26 && sprites.sapling[1] === 38, JSON.stringify(sprites.sapling));
  check('⑥ 산딸기 덤불 그림 로드(38×30)', !!sprites.berry && sprites.berry[0] === 38 && sprites.berry[1] === 30, JSON.stringify(sprites.berry));
}

// ── ⑦ 캐릭터 시트는 그대로 ─────────────────────────────
{
  const cs = await page.evaluate(() => window.__game.charSize);
  check('⑦ 캐릭터 셀 64×80 그대로', cs.w === 64 && cs.h === 80, `${cs.w}×${cs.h}`);
}

// ── ⑧ 콘솔 오류 ────────────────────────────────────────
check('⑧ 콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await ctx.close();
await browser.close();

const bad = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - bad}/${results.length} 통과`);
process.exit(bad ? 1 : 0);
