// 포근한 마을 v19 — 아이템 획득 "즉각 반응" E2E
//  ① 입력(스페이스) 그 프레임(≤50ms)에 획득 팝업 + 가방 숫자 — 풀·돌·나무(가지)·작물, 각 5회 중앙값
//  ② 서버 요청도 입력 즉시 발사(타격 시점까지 기다리지 않음), 장애물·작물 그림은 타격 때까지 서 있음
//  ③ 응답 역순 도착(먼저 보낸 요청의 응답이 900ms 늦게) — 가방 숫자가 되돌아가지 않음, 옛 응답은 버림
//  ④ 서버 거절 — 그 동작만 되돌리고 토스트 1회, 팝업은 한 번만
//  ⑤ 서버가 1.5초 느려도 팝업·숫자는 즉시
// 사용: sh tests/run-v17.sh tests/instant-items.mjs   (wrangler 가 있으면 sh tests/run-local.sh tests/instant-items.mjs)
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('#name-input', '즉시');
await page.click('#enter-btn');
await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
await sleep(400);

const refill = () => page.evaluate(async () => { await window.__game.act('grant', { stamina: 1 }); await window.__game.refresh(); });

/** 장애물 옆 설 수 있는 칸에 서서 그쪽을 봅니다. */
async function standNext(kind, used = []) {
  return page.evaluate(([kind, used]) => {
    const g = window.__game;
    const blocked = (x, y) => g.solidAt(x, y) || g.state.obstacles.some((o) => o.gx === x && o.gy === y);
    for (const o of g.state.obstacles) {
      if (o.kind !== kind || used.includes(o.gx + ',' + o.gy)) continue;
      for (const [dx, dy, dir] of [[0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left'], [0, 1, 'up']]) {
        if (blocked(o.gx + dx, o.gy + dy)) continue;
        g.clearSwing(); g.teleportTile(o.gx + dx, o.gy + dy); g.face(dir);
        const t = g.targetTile();
        if (t.gx === o.gx && t.gy === o.gy) return o;
      }
    }
    return null;
  }, [kind, used]);
}

/** 스페이스 한 번 → 같은 태스크 안/다음 프레임까지 팝업·가방이 바뀌었는지 ms 로. */
const press = (item) => page.evaluate(async (item) => {
  const g = window.__game;
  const inv0 = g.state.inventory[item] || 0;
  const pop0 = document.querySelectorAll('.pickup').length;
  const seq0 = g.net.seq;
  const t0 = performance.now();
  window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  const sync = {
    popup: document.querySelectorAll('.pickup').length > pop0,
    inv: (g.state.inventory[item] || 0) > inv0,
    sent: g.net.seq > seq0,
    ghostHold: g.ghosts.some((x) => x.t < 0),
    cropHold: g.cropHold.length > 0,
  };
  const frame = await new Promise((r) => requestAnimationFrame((ts) => r(ts - t0)));
  return { ...sync, ms: performance.now() - t0, frame, popupMs: g.net.lastPickupMs };
}, item);

// ── ① ② 장애물 3종 ─────────────────────────────────
for (const [kind, item] of [['weed', 'fiber'], ['stone', 'stone'], ['branch', 'wood']]) {
  await refill();
  const used = [];
  const rows = [];
  for (let i = 0; i < 5; i++) {
    const o = await standNext(kind, used);
    if (!o) break;
    used.push(o.gx + ',' + o.gy);
    await sleep(80);
    rows.push(await press(item));
    await sleep(500);
  }
  const ok = rows.length >= 3 && rows.every((r) => r.popup && r.inv && r.sent);
  check(`① ${kind}: 입력 그 태스크에서 팝업·가방·요청 (${rows.length}회)`, ok, `팝업 중앙값 ${median(rows.map((r) => r.popupMs)).toFixed(1)}ms`);
  check(`① ${kind}: 입력→팝업 ≤50ms`, median(rows.map((r) => r.popupMs)) <= 50);
  check(`② ${kind}: 장애물 그림은 타격 때까지 서 있음(잔상 hold)`, rows.every((r) => r.ghostHold));
}

// ── ① ② 작물 수확 ─────────────────────────────────
{
  const n = await page.evaluate(async () => {
    const g = window.__game;
    await g.act('grant', { item: 'seed-turnip', qty: 5 });
    await g.act('grant', { stamina: 1 });
    const f = g.cfg.farm;
    let done = 0;
    for (let y = f.y1 + 1; y <= f.y2 && done < 4; y += 2) for (let x = f.x1; x <= f.x2 && done < 4; x++) {
      if (g.solidAt(x, y) || g.solidAt(x, y - 1) || g.OBS.has(x + ',' + y) || g.OBS.has(x + ',' + (y - 1))) continue;
      if (!(await g.act('till', { gx: x, gy: y, dir: 'down' }))) continue;
      if (await g.act('plant', { gx: x, gy: y, seed: 'seed-turnip' })) done++;
    }
    for (let i = 0; i < 6; i++) await g.act('growall', {});
    await g.refresh();
    return done;
  });
  const plots = await page.evaluate(() => window.__game.state.plots.filter((p) => p.ready).map((p) => ({ gx: p.gx, gy: p.gy, item: p.item })));
  const rows = [];
  for (const p of plots.slice(0, 4)) {
    await page.evaluate(([gx, gy]) => { const g = window.__game; g.clearSwing(); g.teleportTile(gx, gy - 1); g.face('down'); }, [p.gx, p.gy]);
    await sleep(80);
    rows.push(await press(p.item));
    await sleep(500);
  }
  check(`① 작물 수확: 입력 그 태스크에서 팝업·가방·요청 (${rows.length}/${n}회)`, rows.length >= 3 && rows.every((r) => r.popup && r.inv && r.sent),
    `팝업 중앙값 ${rows.length ? median(rows.map((r) => r.popupMs)).toFixed(1) : '-'}ms`);
  check('② 작물 그림은 손이 닿을 때까지 그대로(cropHold)', rows.every((r) => r.cropHold));
}

// ── ③ 응답 역순 도착 ───────────────────────────────
{
  await refill();
  let n = 0;
  await page.route('**/api/action', async (route) => {
    const body = route.request().postDataJSON() || {};
    const d = body.type === 'clear' ? (n++ % 2 === 0 ? 900 : 100) : 0;
    const resp = await route.fetch();          // 서버 처리 순서는 보낸 순서 그대로
    await sleep(d);                            // 응답만 첫 번째가 늦게 도착
    await route.fulfill({ response: resp });
  });
  const o1 = await standNext('weed');
  const inv0 = await page.evaluate(() => window.__game.state.inventory.fiber || 0);
  const drop0 = await page.evaluate(() => window.__game.net.staleDropped);
  await page.evaluate(() => window.__game.useTool());
  await sleep(450);
  await standNext('weed', [o1.gx + ',' + o1.gy]);
  const trace = await page.evaluate(async (inv0) => {
    const g = window.__game;
    g.useTool();
    const seen = [];
    const t0 = performance.now();
    await new Promise((done) => {
      const tick = () => { seen.push((g.state.inventory.fiber || 0) - inv0); if (performance.now() - t0 > 1800) return done(); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    return seen;
  }, inv0);
  await page.unroute('**/api/action');
  const dipped = trace.some((v, i) => i && v < Math.max(...trace.slice(0, i)));
  const drop1 = await page.evaluate(() => window.__game.net.staleDropped);
  check('③ 응답 역순 도착에도 가방 숫자가 되돌아가지 않음', !dipped && trace[trace.length - 1] === 2, `최종 +${trace[trace.length - 1]}`);
  check('③ 늦게 온 옛 응답(seq 작음)은 버림', drop1 > drop0, `버린 응답 ${drop1 - drop0}`);
}

// ── ④ 서버 거절 → 그 동작만 되돌림 + 토스트 1회 ─────────
{
  await refill();
  await sleep(300);
  await page.route('**/api/action', async (route) => {
    const body = route.request().postDataJSON() || {};
    if (body.type === 'clear') {
      await sleep(250);
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'busy', message: '잠시 후 다시 해 주세요.' }) });
    }
    return route.continue();
  });
  const o = await standNext('weed');
  const before = await page.evaluate(() => ({ inv: window.__game.state.inventory.fiber || 0, st: window.__game.state.me.stamina }));
  const pops = await page.evaluate(() => document.querySelectorAll('.pickup').length);
  const r = await press('fiber');
  await sleep(450);
  const mid = await page.evaluate(([gx, gy]) => ({
    inv: window.__game.state.inventory.fiber || 0, st: window.__game.state.me.stamina,
    obs: window.__game.OBS.has(gx + ',' + gy), toast: document.querySelector('#toast').textContent,
    toastShown: !document.querySelector('#toast').hidden,
    pops: document.querySelectorAll('.pickup').length,
  }), [o.gx, o.gy]);
  await page.unroute('**/api/action');
  check('④ 거절 전에는 즉시 +1 이 보였음', r.inv && r.popup);
  check('④ 거절되면 가방·기력·장애물이 그 동작만큼 되돌아옴', mid.inv === before.inv && mid.st === before.st && mid.obs, JSON.stringify(mid));
  check('④ 토스트로 알림 · 팝업은 한 번만', mid.toastShown && /다시/.test(mid.toast) && mid.pops - pops <= 1);
}

// ── ⑤ 서버 1.5초 지연에서도 즉시 ─────────────────────
{
  await refill();
  await page.route('**/api/action', async (route) => { await sleep(1500); await route.continue(); });
  const o = await standNext('stone');
  const r = o ? await press('stone') : null;
  check('⑤ 느린 서버(1.5초)에서도 돌 획득 팝업·숫자 즉시', !!r && r.popup && r.inv, r ? `${r.popupMs.toFixed(1)}ms` : '돌 없음');
  await sleep(1800);
  await page.unroute('**/api/action');
  const after = await page.evaluate(() => window.__game.net.inflight);
  check('⑤ 응답 뒤 요청이 남지 않음', after === 0);
}

check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const fail = results.filter((r) => !r.ok);
console.log(`\n${results.length - fail.length}/${results.length} 통과`);
process.exit(fail.length ? 1 : 0);
