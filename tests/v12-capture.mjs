// 포근한 마을 v12 — 최종 스크린샷 (도구 스윙 4방향 · 범위 하이라이트 · 강화 상점 · 아침 정산 · 모바일 가로)
// 사용: SHOT=/workspace/downloads/cozy-village-pixel-v7 sh tests/run-local.sh tests/v12-capture.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v7';
const RAW = `${SHOT}/_raw`;
fs.mkdirSync(RAW, { recursive: true });

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];

async function newPage(opts, tag) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { errors.push(`${tag}: ${e.message}`); console.log('PAGEERROR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${tag}: ${m.text()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.fill('#name-input', '유준');
  await page.click('#enter-btn');
  await page.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
  await page.waitForFunction(() => window.__game && window.__game.state);
  await page.waitForTimeout(600);
  return page;
}

// 밭 만들기 (기력을 계속 채우며 장애물 제거 → 갈기 → 심기)
async function makeField(page, x0, y0, w, h) {
  await page.evaluate(async ([x0, y0, w, h]) => {
    const g = window.__game;
    const crops = ['seed-turnip', 'seed-potato', 'seed-strawberry', 'seed-corn'];
    let n = 0;
    for (let gy = y0; gy < y0 + h; gy++) {
      for (let gx = x0; gx < x0 + w; gx++) {
        await g.act('grant', { stamina: 1 });
        await g.act('clear', { gx, gy });
        await g.act('till', { gx, gy });
        const seed = crops[n % crops.length];
        await g.act('grant', { item: seed, qty: 1 });
        await g.act('plant', { gx, gy, seed });
        n++;
      }
    }
    await g.act('growall');
    await g.act('growall');
    await g.refresh();
    document.getElementById('toast').hidden = true;
  }, [x0, y0, w, h]);
}

async function hideToast(page) {
  await page.evaluate(() => {
    const t = document.getElementById('toast');
    t.hidden = true;
    t.textContent = '';
    clearTimeout(window.__toastTimer);
    document.getElementById('dialogue').hidden = true;
  });
}

async function cropAround(page, name, w = 170, h = 150) {
  const box = await page.evaluate(([ww, hh]) => {
    const zoom = window.__game.zoom;
    return {
      x: Math.round(innerWidth / 2 - (ww / 2) * zoom),
      y: Math.round(innerHeight / 2 - (hh / 2) * zoom),
      width: Math.round(ww * zoom), height: Math.round(hh * zoom),
    };
  }, [w, h]);
  await page.screenshot({ path: `${RAW}/${name}.png`, clip: box });
}

// ── 데스크톱 ─────────────────────────────────────
const page = await newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }, 'desktop');
await page.evaluate(async () => {
  const g = window.__game;
  await g.setClock(600);
  g.teleportTile(17, 18);
  g.face('down');
  g.setTool('hoe');
  await g.refresh();
  document.getElementById('toast').hidden = true;
});
await page.waitForTimeout(500);

// 1~4) 1 · 3 · 5 · 9칸 하이라이트
await cropAround(page, 'hl-1', 130, 120);
for (const [i, name] of [[1, 'hl-3'], [2, 'hl-5'], [3, 'hl-9']]) {
  await page.evaluate(async () => {
    const g = window.__game;
    await g.act('grant', { coins: 5000 });
    await g.refresh();
  });
  await page.evaluate(async () => { await window.__game.upgrade('hoe'); await window.__game.refresh(); });
  await page.waitForTimeout(320);
  await cropAround(page, name, 150, 130);
}
await hideToast(page);
await page.screenshot({ path: `${SHOT}/08-highlight-9-full.png` });

// 5) 밭과 작물
await makeField(page, 15, 20, 4, 4);
await page.evaluate(() => {
  const g = window.__game;
  g.teleportTile(16, 19);
  g.face('down');
  g.setTool('hoe');
});
await page.waitForTimeout(700);
await hideToast(page);
await page.screenshot({ path: `${SHOT}/01-farm-crops.png` });

// 6) 스윙 4방향 × 3프레임
for (const dir of ['down', 'up', 'left', 'right']) {
  for (const prog of [0.2, 0.52, 0.86]) {
    await page.evaluate(([d, p]) => window.__game.setSwing('hoe', d, p, true), [dir, prog]);
    await page.waitForTimeout(90);
    await cropAround(page, `swing-${dir}-${Math.round(prog * 100)}`, 130, 120);
  }
}
for (const tool of ['water', 'scythe']) {
  for (const prog of [0.3, 0.6, 0.9]) {
    await page.evaluate(([t, p]) => window.__game.setSwing(t, 'down', p, true), [tool, prog]);
    await page.waitForTimeout(90);
    await cropAround(page, `swing-${tool}-${Math.round(prog * 100)}`, 130, 120);
  }
}
await page.evaluate(() => window.__game.clearSwing());

// 7) 실제 A 입력 — 파편이 튀는 순간
await page.evaluate(async () => {
  const g = window.__game;
  await g.act('grant', { stamina: 1 });
  const st = await g.refresh();
  document.getElementById('toast').hidden = true;
  const obs = new Set(st.obstacles.map((o) => o.gx + ',' + o.gy));
  const plots = new Set(st.plots.map((pl) => pl.gx + ',' + pl.gy));
  const cfg = g.CFG;
  const ok = (gx, gy) => gx >= cfg.farm.x1 && gx <= cfg.farm.x2 && gy >= cfg.farm.y1 && gy <= cfg.farm.y2
    && cfg.ground[gy][gx] === '.' && !obs.has(gx + ',' + gy) && !plots.has(gx + ',' + gy);
  let spot = null;
  for (let gy = cfg.farm.y1; gy <= cfg.farm.y2 && !spot; gy++) {
    for (let gx = cfg.farm.x1; gx <= cfg.farm.x2 && !spot; gx++) {
      if (ok(gx, gy) && ok(gx - 1, gy) && ok(gx + 1, gy) && ok(gx - 1, gy + 1) && ok(gx, gy + 1) && ok(gx + 1, gy + 1)) {
        spot = { gx, gy };
      }
    }
  }
  if (spot) g.teleportTile(spot.gx, spot.gy);
  g.face('down');
  g.setTool('hoe');
});
await page.waitForTimeout(350);
await page.evaluate(() => window.__game.useTool());
await page.waitForTimeout(400);
await cropAround(page, 'swing-impact', 150, 130);
await page.waitForTimeout(600);

// 8) 도구 강화 상점
await hideToast(page);
await page.evaluate(() => window.__game.openShopTab('tools'));
await page.waitForTimeout(450);
await page.screenshot({ path: `${SHOT}/09-shop-tools.png` });
await page.evaluate(() => document.querySelector('#modal [data-close]')?.click());

// 9) 농사 레벨업 배너
await page.evaluate(async () => {
  const g = window.__game;
  for (let i = 0; i < 12; i++) {
    await g.act('grant', { stamina: 1 });
    await g.act('till', { gx: 21 + (i % 5), gy: 26 + (i % 4), dir: 'down' });
  }
  await g.refresh();
  document.getElementById('toast').hidden = true;
  g.teleportTile(16, 16);
  g.face('down');
  g.setTool('hoe');
  await new Promise((r) => setTimeout(r, 120));
  g.showLevelUp(`농사 Lv.${g.state.me.farming.level}`, '기력 20% 절약', 'skill');
});
await page.waitForTimeout(420);
await page.screenshot({ path: `${SHOT}/10-levelup.png` });
await page.waitForTimeout(2400);

// 10) 아침 정산
await page.evaluate(async () => {
  const g = window.__game;
  for (const [item, n] of [['turnip', 9], ['potato', 6], ['strawberry', 4], ['corn', 3], ['wood', 5]]) {
    await g.act('grant', { item, qty: n });
    await g.act('ship', { item, qty: n });
  }
  await g.refresh();
  g.joinHouse(g.state.me.slot);
  await new Promise((r) => setTimeout(r, 300));
  await g.sleep();
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${SHOT}/11-morning-settlement.png` });
await page.evaluate(() => document.getElementById('morning-ok').click());
await page.waitForTimeout(400);
await hideToast(page);
await page.screenshot({ path: `${SHOT}/02-morning-day.png` });

// 11) 가방 (농사 레벨·도구 등급)
await page.evaluate(() => window.__game.openBag());
await page.waitForTimeout(400);
await page.screenshot({ path: `${SHOT}/12-bag-skill.png` });
await page.evaluate(() => document.querySelector('#modal [data-close]')?.click());

// ── 모바일 가로 ───────────────────────────────────
const pm = await newPage({
  viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
}, 'mobile');
await pm.evaluate(async () => {
  const g = window.__game;
  await g.setClock(600);
  g.teleportTile(17, 18);
  g.face('down');
  g.setTool('hoe');
  await g.refresh();
});
await makeField(pm, 15, 19, 3, 3);
await pm.evaluate(async () => {
  const g = window.__game;
  for (let i = 0; i < 4; i++) await g.act('grant', { coins: 5000 });
  await g.upgrade('hoe'); await g.upgrade('hoe'); await g.upgrade('hoe');
  await g.upgrade('water');
  await g.refresh();
  g.teleportTile(16, 18);
  g.face('down');
  g.setTool('hoe');
  document.getElementById('toast').hidden = true;
});
await pm.waitForTimeout(2900);
await hideToast(pm);
await pm.waitForTimeout(120);
await pm.screenshot({ path: `${SHOT}/13-mobile-landscape.png` });
await pm.evaluate(() => window.__game.setSwing('hoe', 'down', 0.55, true));
await pm.waitForTimeout(150);
await pm.screenshot({ path: `${SHOT}/14-mobile-swing.png` });
await pm.evaluate(() => window.__game.clearSwing());

await pm.evaluate(async () => {
  const g = window.__game;
  for (const [item, n] of [['turnip', 9], ['potato', 6], ['strawberry', 4], ['corn', 3]]) {
    await g.act('grant', { item, qty: n }); await g.act('ship', { item, qty: n });
  }
  await g.refresh();
  g.joinHouse(g.state.me.slot);
  await new Promise((r) => setTimeout(r, 300));
  await g.sleep();
});
await pm.waitForTimeout(2500);
await pm.screenshot({ path: `${SHOT}/15-mobile-morning.png` });
await pm.evaluate(() => document.getElementById('morning-ok').click());
await pm.waitForTimeout(300);

await pm.evaluate(() => window.__game.openShopTab('tools'));
await pm.waitForTimeout(450);
await pm.screenshot({ path: `${SHOT}/16-mobile-shop.png` });

console.log('errors:', errors.length ? errors.join(' | ') : 'none');
console.log('saved to', SHOT);
await browser.close();
