// v19 실서버 검수 캡처 — 초상화 4명 대화창 · 솔바람골 · 콩이 · 휴대폰 가로
// 사용: BASE=https://cozy-village.kim-eundong.workers.dev node tests/v19-live-shots.mjs
import { chromium } from './lib/playwright.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'https://cozy-village.kim-eundong.workers.dev';
const OUT = process.env.OUT || '/workspace/downloads/cozy-village-v19-live';
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];

async function enter(browser, { name, viewport, mobile }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: mobile ? 2 : 1, isMobile: !!mobile, hasTouch: !!mobile });
  const page = await ctx.newPage();
  const errors = [], bad = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden, null, { timeout: 15000 });
  await sleep(900);
  return { page, errors, bad };
}

const g = (page, fn, arg) => page.evaluate(fn, arg);
const endDay = (page) => g(page, async () => {
  // 실서버에는 테스트용 debug 라우트가 없으므로 진짜 침대에서 자는 흐름을 씁니다
  const gz = window.__game;
  const slot = gz.state.me.slot;
  gz.joinHouse(slot);
  await new Promise((r) => setTimeout(r, 200));
  await gz.sleep();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const m = document.querySelector('#morning');
    if (m && !m.hidden) { document.querySelector('#morning-ok')?.click(); break; }
  }
  return gz.state.day;
});

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const out = {};

// ── 데스크톱 ───────────────────────────────────────────
const { page, errors, bad } = await enter(browser, { name: '초상화점검', viewport: { width: 1440, height: 860 } });
out.desktop = { errors, bad };

out.assets = await g(page, async () => {
  const r = await fetch('/assets/v19-assets.json', { cache: 'no-cache' });
  return { manifest: await r.json(), portraits: Object.keys(window.__game.portraits), kong: !!window.__game.chars.kong?.down?.length };
});
out.villageCode = await g(page, () => window.__game.state.village?.code || window.__game.G.village || null);

// 초상화 대화창 4명 (데스크톱 128px)
for (const [who, id, face, role, line] of [
  ['달이', 'dal', 'smile', '잡화점 주인', '아침 볕빛이 제일 밝아. 오늘은 강가에 가 볼래?'],
  ['모모', 'momo', 'base', '낚시꾼', '쉿, 물고기 도망가… 아, 새로 온 농부들이구나.'],
  ['보리', 'bori', 'smile', '이웃 농부', '허허, 옆집 새 식구들이구만! 흙 만지는 손이 야무져 보여.'],
  ['콩이', 'kong', 'worry', '견습 우체부', '어라, 지도엔 분명 이 근처였는데…'],
]) {
  await g(page, (a) => window.__game.showDialogue(a.who, a.role, a.line, a.id, { face: a.face }), { who, role, line, id, face });
  await sleep(350);
  out[`dlg_${id}`] = await g(page, () => ({
    hidden: document.querySelector('#dlg-portrait').hidden,
    w: document.querySelector('#dlg-portrait').getBoundingClientRect().width,
    face: document.querySelector('#dialogue').dataset.face,
    display: getComputedStyle(document.querySelector('#dialogue')).display,
  }));
  await page.screenshot({ path: `${OUT}/dialogue-${id}.png` });
  const crop = await g(page, () => {
    const r = document.querySelector('#dialogue').getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
  });
  await page.screenshot({ path: `${OUT}/dialogue-${id}-closeup.png`, clip: crop });
  await g(page, () => { document.querySelector('#dialogue').hidden = true; });
}

// ── 솔바람골 마을 · 전환 배너 ───────────────────────────
await g(page, () => window.__game.goScene('village', 8 * 16 + 8, 33 * 16 + 12, 'down'));
await sleep(500);
out.banner = await g(page, () => ({ shown: !document.querySelector('#place-banner').hidden, name: document.querySelector('#place-banner-name')?.textContent }));
await page.screenshot({ path: `${OUT}/village-banner.png` });
await sleep(2200);

// 콩이 등장(E1) 뒤 — 3일차 (실제 취침 흐름으로 하루씩 넘김)
await endDay(page); await sleep(300);
await endDay(page); await sleep(400);
await g(page, () => window.__game.refresh());
await sleep(400);
out.day = await g(page, () => window.__game.state.day);
out.kongVisible = await g(page, () => window.__game.story.villagerVisible('kong'));
await g(page, () => window.__game.goScene('village', 8 * 16 + 8, 33 * 16 + 12, 'left'));
await sleep(600);
// E1 장면을 보고(빠르게 넘김) — 콩이가 마을에 남는다
await g(page, () => window.__game.teleportTile(5, 33));
await sleep(900);
for (let i = 0; i < 14 && await g(page, () => window.__game.story.sceneOpen()); i++) {
  await g(page, () => { const el = document.querySelector('#dlg-story'); if (el && !el.hidden) el.click(); });
  await page.keyboard.press('Space');
  await sleep(120);
}
await g(page, () => window.__game.refresh());
await sleep(500);
out.npcs = await g(page, () => (window.__game.npcs || []).map((n) => ({ id: n.id, x: Math.round(n.x), y: Math.round(n.y) })));
await page.screenshot({ path: `${OUT}/village-solbaramgol.png` });

// 콩이 근처로 이동해 걷는 모습
const kong = (out.npcs || []).find((n) => n.id === 'kong');
if (kong) {
  await g(page, (k) => { window.__game.teleportTile(Math.round(k.x / 16) + 2, Math.round(k.y / 16) + 1); window.__game.face('left'); }, kong);
  await sleep(700);
  await page.screenshot({ path: `${OUT}/kong-in-village.png` });
  const box = await g(page, (k) => {
    const gz = window.__game, z = gz.zoom;
    const cx = (k.x - gz.cam.x) * z, cy = (k.y - gz.cam.y) * z;
    return { x: Math.max(0, Math.round(cx - 90)), y: Math.max(0, Math.round(cy - 110)), width: 180, height: 150 };
  }, kong);
  await page.screenshot({ path: `${OUT}/kong-closeup.png`, clip: box });
}

out.desktop.errors = errors;
out.desktop.bad = bad;
await page.context().close();

// ── 휴대폰 가로(아이폰) ────────────────────────────────
const mob = await enter(browser, { name: '초상화점검', viewport: { width: 844, height: 390 }, mobile: true });
await g(mob.page, () => window.__game.showDialogue('콩이', '견습 우체부', '앗, 안녕하세요! 견습 우체부 콩이예요!', 'kong', { face: 'surprise' }));
await sleep(400);
out.mobile = await g(mob.page, () => ({
  hidden: document.querySelector('#dlg-portrait').hidden,
  w: document.querySelector('#dlg-portrait').getBoundingClientRect().width,
  face: document.querySelector('#dialogue').dataset.face,
  errors: 0,
}));
await mob.page.screenshot({ path: `${OUT}/mobile-kong-dialogue.png` });
out.mobileErrors = mob.errors;
out.mobileBad = mob.bad;
await mob.page.context().close();

await browser.close();
console.log(JSON.stringify(out, null, 2));
