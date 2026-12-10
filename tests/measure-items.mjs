// 포근한 마을 v19 — 아이템 획득 지연 계측 (진단용, 결과는 docs/v19-instant-items-diagnosis.md)
// 입력(스페이스 keydown) → 획득 팝업 DOM(.pickup) 생성 → 인벤토리(S.inventory) 증가 까지를 performance.now() 로 잽니다.
// 풀(weed→fiber) · 나뭇가지(branch→wood) · 나무(tree→wood) · 돌(stone→stone) · 작물 수확 각 N회, 중앙값.
// 같은 실행에서 /api/action 의 서버 왕복·응답 크기(PerformanceObserver resource), 응답 역순 도착 시 깜빡임,
// 팝업 1회당 레이아웃/스타일 재계산(CDP Performance 지표), CPU 4배 느림에서의 프레임 시간도 함께 잽니다.
// 사용: sh tests/run-v17.sh tests/measure-items.mjs   (N=10 기본, JSON=1 이면 마지막에 JSON 출력)
import { chromium } from './lib/playwright.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const N = Number(process.env.N || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? +(s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]).toFixed(1) / 2 : NaN; };
const r1 = (v) => Math.round(v * 10) / 10;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.fill('#name-input', '계측');
await page.click('#enter-btn');
await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
await sleep(500);

// 페이지 안 계측기: 매 rAF 마다 팝업 수와 인벤토리 값을 봅니다.
await page.evaluate(() => {
  window.__m = {
    res: [],
    po: new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name.includes('/api/action')) window.__m.res.push(e); }),
  };
  window.__m.po.observe({ type: 'resource', buffered: false });
});

/** 스페이스를 눌러 한 번 쓰고, 팝업·인벤토리가 바뀐 시각(입력 기준 ms)을 돌려줍니다. */
async function trial(item) {
  return page.evaluate(async (item) => {
    const g = window.__game;
    const inv0 = g.state.inventory[item] || 0;
    const pop0 = document.querySelectorAll('.pickup').length;
    const resN = window.__m.res.length;
    let tPopup = null, tInv = null, tPopupFrame = null, tInvFrame = null, dip = false, maxInv = inv0;
    const t0 = performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
    // 같은 태스크 안에서 바로 바뀌었으면(동기 반영) 0ms 로 기록
    if (document.querySelectorAll('.pickup').length > pop0) tPopup = performance.now() - t0;
    if ((g.state.inventory[item] || 0) > inv0) tInv = performance.now() - t0;
    await new Promise((done) => {
      const end = performance.now() + 800;
      const tick = (ts) => {
        const now = performance.now();
        const inv = g.state.inventory[item] || 0;
        if (tPopup == null && document.querySelectorAll('.pickup').length > pop0) tPopup = now - t0;
        if (tPopupFrame == null && tPopup != null) tPopupFrame = ts - t0;
        if (tInv == null && inv > inv0) tInv = now - t0;
        if (tInvFrame == null && tInv != null) tInvFrame = ts - t0;
        if (inv > maxInv) maxInv = inv;
        if (maxInv > inv0 && inv < maxInv) dip = true;
        if (now > end) return done();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const net = window.__m.res.slice(resN).find((e) => e.name.includes('/api/action'));
    return {
      tPopup, tInv, tPopupFrame, tInvFrame, dip,
      reqStart: net ? net.startTime - t0 : null,
      rtt: net ? net.duration : null,
      ttfb: net ? net.responseStart - net.requestStart : null,
      bytes: net ? (net.encodedBodySize || net.transferSize) : null,
      respAt: net ? net.responseEnd - t0 : null,
    };
  }, item);
}

/** 장애물 하나를 골라 위·왼쪽·오른쪽·아래 중 설 수 있는 칸에 서서 그쪽을 봅니다. */
async function standAbove(kind, used) {
  return page.evaluate(([kind, used]) => {
    const g = window.__game;
    const blocked = (x, y) => g.solidAt(x, y) || g.state.obstacles.some((o) => o.gx === x && o.gy === y);
    const sides = [[0, -1, 'down'], [-1, 0, 'right'], [1, 0, 'left'], [0, 1, 'up']];
    for (const o of g.state.obstacles) {
      if (o.kind !== kind || used.includes(o.gx + ',' + o.gy)) continue;
      for (const [dx, dy, dir] of sides) {
        const x = o.gx + dx, y = o.gy + dy;
        if (blocked(x, y)) continue;
        g.clearSwing();
        g.teleportTile(x, y);
        g.face(dir);
        const t = g.targetTile();
        if (t.gx !== o.gx || t.gy !== o.gy) continue;
        return o;
      }
    }
    return null;
  }, [kind, used]);
}

const out = {};
const refill = () => page.evaluate(async () => { await window.__game.act('grant', { stamina: 1 }); await window.__game.refresh(); });

for (const [label, kind, item] of [['풀(weed)', 'weed', 'fiber'], ['나뭇가지(branch→wood)', 'branch', 'wood'], ['나무(tree→wood)', 'tree', 'wood'], ['돌(stone)', 'stone', 'stone']]) {
  const used = [];
  const rows = [];
  for (let i = 0; i < N; i++) {
    if (i % 4 === 0) await refill();
    const o = await standAbove(kind, used);
    if (!o) break;
    used.push(o.gx + ',' + o.gy);
    await sleep(120);
    rows.push(await trial(item));
    await sleep(150);
  }
  out[label] = rows;
}

// 작물 수확: 밭을 갈고 심고 growall 로 다 키운 뒤 하나씩 거둡니다.
{
  await page.evaluate(async (n) => {
    const g = window.__game;
    await g.act('grant', { item: 'seed-turnip', qty: 20 });
    await g.act('grant', { stamina: 1 });
    const f = g.cfg.farm;
    let done = 0;
    for (let y = f.y1; y <= f.y2 && done < n; y += 2) {
      for (let x = f.x1; x <= f.x2 && done < n; x++) {
        if (g.solidAt(x, y) || g.solidAt(x, y - 1) || g.OBS.has(x + ',' + y)) continue;
        const r = await g.act('till', { gx: x, gy: y, dir: 'down' });
        if (!r) continue;
        const p = await g.act('plant', { gx: x, gy: y, seed: 'seed-turnip' });
        if (p) done++;
        if (done % 8 === 0) await g.act('grant', { stamina: 1 });
      }
    }
    for (let i = 0; i < 6; i++) await g.act('growall', {});
    await g.refresh();
  }, N);
  const rows = [];
  const plots = await page.evaluate(() => window.__game.state.plots.filter((p) => p.ready).map((p) => ({ gx: p.gx, gy: p.gy, item: p.item })));
  for (const p of plots.slice(0, N)) {
    if (rows.length % 4 === 0) await refill();
    await page.evaluate(([gx, gy]) => { const g = window.__game; g.clearSwing(); g.teleportTile(gx, gy - 1); g.face('down'); }, [p.gx, p.gy]);
    await sleep(120);
    rows.push(await trial(p.item));
    await sleep(150);
  }
  out['작물 수확(turnip)'] = rows;
}

// ── b. 응답 역순 도착: 첫 요청 900ms, 둘째 100ms 지연 ─────────
let inversion = null;
{
  await refill();
  let n = 0;
  await page.route('**/api/action', async (route) => {
    const body = route.request().postDataJSON?.() || {};
    // 서버 처리 순서는 그대로 두고 '응답'만 늦게 돌려줍니다(먼저 보낸 요청의 응답이 나중에 도착).
    const d = body.type === 'clear' ? (n++ % 2 === 0 ? 900 : 100) : 0;
    const resp = await route.fetch();
    await sleep(d);
    await route.fulfill({ response: resp });
  });
  const used = [];
  const o1 = await standAbove('weed', used); used.push(o1.gx + ',' + o1.gy);
  inversion = await page.evaluate(async ([o1]) => {
    const g = window.__game;
    const inv0 = g.state.inventory.fiber || 0;
    const samples = [];
    const t0 = performance.now();
    g.useTool();
    // 첫 스윙이 타격(→요청 발사)을 지나면 옆 풀로 옮겨 두 번째
    await new Promise((r) => setTimeout(r, 320));
    const o2 = g.state.obstacles.find((x) => x.kind === 'weed' && !(x.gx === o1.gx && x.gy === o1.gy) &&
      !g.state.obstacles.some((y) => y.gx === x.gx && y.gy === x.gy - 1) && !g.solidAt(x.gx, x.gy - 1));
    g.teleportTile(o2.gx, o2.gy - 1); g.face('down');
    g.useTool();
    await new Promise((done) => {
      const tick = () => {
        samples.push([Math.round(performance.now() - t0), (g.state.inventory.fiber || 0) - inv0]);
        if (performance.now() - t0 > 2000) return done();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    // 값이 바뀐 지점만 남깁니다
    const steps = samples.filter((s, i) => i === 0 || s[1] !== samples[i - 1][1]);
    let max = 0, dipMs = 0, dipAt = null;
    for (let i = 0; i < samples.length; i++) {
      const [t, v] = samples[i];
      if (v > max) max = v;
      else if (v < max) { if (dipAt == null) dipAt = t; dipMs += i ? t - samples[i - 1][0] : 0; }
    }
    return { steps, final: (g.state.inventory.fiber || 0) - inv0, dipAt, dipMs };
  }, [o1]);
  await page.unroute('**/api/action');
}

// ── d. 팝업 1회당 레이아웃·스타일 재계산, CPU 4배 느림 프레임 ─────────
let domCost = null;
{
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  // 아무것도 안 하는 1초 vs 매 1초에 팝업 1개+renderHUD (서버 없이 연출만)
  const idle0 = await metrics(); await sleep(1000); const idle1 = await metrics();
  await refill();
  const ob = await standAbove('weed', []);
  await sleep(150);
  const pop0 = await metrics();
  await trial('fiber');          // 0.8초 창 안에 획득 1회
  const pop1 = await metrics();
  const perSec = (a, b, k) => r1((b[k] - a[k]) / 0.8);
  const diff = (a, b, k) => r1(b[k] - a[k]);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const idleWorst = r1(await page.evaluate(async () => {
    const ft = []; let last = performance.now(); const t0 = last;
    await new Promise((done) => { const tick = (ts) => { ft.push(ts - last); last = ts; if (ts - t0 > 900) return done(); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    return Math.max(...ft.slice(1));
  }));
  await refill();
  const used = [ob.gx + ',' + ob.gy];
  const frames = [];
  for (let i = 0; i < 5; i++) {
    const o = await standAbove('weed', used);
    if (!o) break;
    used.push(o.gx + ',' + o.gy);
    await sleep(150);
    frames.push(await page.evaluate(async () => {
      const ft = [];
      let last = performance.now();
      const t0 = last;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true }));
      await new Promise((done) => {
        const tick = (ts) => { ft.push(ts - last); last = ts; if (ts - t0 > 900) return done(); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      });
      return Math.max(...ft.slice(1));
    }));
    await sleep(200);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  domCost = {
    idleLayoutsPerSec: diff(idle0, idle1, 'LayoutCount'),
    idleStylePerSec: diff(idle0, idle1, 'RecalcStyleCount'),
    pickupWindowLayoutsPerSec: perSec(pop0, pop1, 'LayoutCount'),
    pickupWindowStylePerSec: perSec(pop0, pop1, 'RecalcStyleCount'),
    idleLayoutMsPerSec: r1((idle1.LayoutDuration - idle0.LayoutDuration) * 1000),
    pickupLayoutMsPerSec: r1((pop1.LayoutDuration - pop0.LayoutDuration) * 1000 / 0.8),
    throttledIdleWorstFrameMs: idleWorst,
    throttledWorstFrameMs: frames.map(r1),
  };
}

// ── 출력 ─────────────────────────────────────────────
console.log(`\n아이템 획득 지연 (N=${N}, ${BASE}) — 중앙값 ms (입력 keydown 기준)`);
console.log('종류 | n | 팝업 DOM | 팝업 프레임 | 인벤토리 | 요청 발사 | 서버 왕복 | TTFB | 응답 바이트 | 응답 도착 | 되돌림');
const summary = {};
for (const [label, rows] of Object.entries(out)) {
  const pick = (k) => med(rows.map((r) => r[k]).filter((v) => v != null));
  const s = {
    n: rows.length,
    popup: pick('tPopup'), popupFrame: pick('tPopupFrame'), inv: pick('tInv'),
    reqStart: pick('reqStart'), rtt: pick('rtt'), ttfb: pick('ttfb'), bytes: pick('bytes'), respAt: pick('respAt'),
    dips: rows.filter((r) => r.dip).length,
  };
  summary[label] = s;
  console.log(`${label} | ${s.n} | ${r1(s.popup)} | ${r1(s.popupFrame)} | ${r1(s.inv)} | ${r1(s.reqStart)} | ${r1(s.rtt)} | ${r1(s.ttfb)} | ${s.bytes} | ${r1(s.respAt)} | ${s.dips}`);
}
console.log('\n응답 역순 도착(첫 요청 900ms·둘째 100ms 지연) — 풀 2개 연속:');
console.log(`  인벤토리 변화(시각ms, +개수): ${JSON.stringify(inversion.steps)}  최종 +${inversion.final}  되돌림 시작 ${inversion.dipAt}ms · 되돌린 시간 ${inversion.dipMs}ms`);
console.log('\nDOM 비용:', JSON.stringify(domCost));
if (errors.length) console.log('페이지 오류:', errors);
if (process.env.JSON) console.log(JSON.stringify({ summary, inversion, domCost }));
await browser.close();
