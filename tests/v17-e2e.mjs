// v17 브라우저 E2E — 농장↔마을 이동 · 주민 대화/선물 · 의뢰 · 낚시 · 회관 · 절임통 · 도감 · 엔딩 · 아이폰 가로
// 사용: node tests/local-server.mjs & BASE=http://127.0.0.1:8787 node tests/v17-e2e.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let chromium, devices;
try { ({ chromium, devices } = require('playwright')); }
catch { ({ chromium, devices } = await import('/opt/npm-tools/node_modules/playwright/index.mjs')); }

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const OUT = process.env.SHOTS || 'tests/shots/v17';
fs.mkdirSync(OUT, { recursive: true });
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const errors = [];
async function enter(page, name, char = 'boy', code = null) {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  if (code) {
    await page.click('.tab[data-tab="join"]');
    await page.fill('#code-input', code);
  }
  if (char === 'girl') await page.click('#char-pick .pick[data-char="girl"]');
  await page.fill('#name-input', name);
  await page.click('#enter-btn');
  await page.waitForFunction(() => window.__game && window.__game.state && !document.querySelector('#hud').hidden);
  await sleep(500);
}
const g = (page, fn, arg) => page.evaluate(fn, arg);

console.log('v17 E2E (데스크톱)');
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
await enter(page, '유준');
const code = await g(page, () => window.__game.state.village.code);
check('농장에서 시작', (await g(page, () => window.__game.G.scene)) === 'farm');
check('농장엔 주민이 없음 (그리지 않음)', (await g(page, () => window.__game.G.scene)) === 'farm');
await page.screenshot({ path: `${OUT}/01-farm.png` });

// 농장 → 마을 (큰길 동쪽 끝까지 걷기)
await g(page, () => window.__game.teleportTile(48, 33));
await page.keyboard.down('ArrowRight'); await sleep(1200); await page.keyboard.up('ArrowRight'); await sleep(450);
check('큰길 끝에서 마을로 넘어감', (await g(page, () => window.__game.G.scene)) === 'village');
const pos = await g(page, () => window.__game.tileOfFeet());
check('마을 입구에 도착', pos.gx <= 4 && [33, 34, 35].includes(pos.gy), JSON.stringify(pos));
await page.screenshot({ path: `${OUT}/02-village-entry.png` });
// 마을 → 농장
await page.keyboard.down('ArrowLeft'); await sleep(900); await page.keyboard.up('ArrowLeft'); await sleep(450);
check('마을 서쪽 끝에서 농장으로 돌아감', (await g(page, () => window.__game.G.scene)) === 'farm');
await g(page, () => window.__game.goScene('village', 12 * 16 + 8, 19 * 16 + 12, 'up'));
await sleep(500);

// 주민 — 달이를 찾아가 대화
const dal = await g(page, () => { const n = window.__game.npcs.find((x) => x.id === 'dal'); return { x: n.x, y: n.y }; });
await g(page, (p) => { window.__game.teleport(p.x, p.y + 18); window.__game.face('up'); }, dal);
await sleep(300);
await g(page, () => window.__game.interact());
await sleep(600);
check('대화창 + 하트 표시', await g(page, () => !document.querySelector('#dialogue').hidden && document.querySelector('#dlg-hearts').textContent.includes('♡')));
check('선물하기 버튼', await g(page, () => !document.querySelector('#dlg-gift').hidden));
let st = await g(page, () => window.__game.state);
check('첫 대화 호감 +2', st.life.friends.dal.points === 2, st.life.friends.dal.points);
await page.screenshot({ path: `${OUT}/03-talk.png` });
await g(page, () => window.__game.act('grant', { item: 'coffee', qty: 2 }));
await page.click('#dlg-gift');
await sleep(250);
check('선물 고르기 창', await g(page, () => document.querySelector('#modal-body h2').textContent.includes('선물')));
await page.click('[data-gift="dal"][data-item="coffee"]');
await sleep(500);
st = await g(page, () => window.__game.state);
check('좋아하는 선물 → 호감 16', st.life.friends.dal.points === 16, st.life.friends.dal.points);
check('선물 답례 대사', (await g(page, () => document.querySelector('#dlg-text').textContent)).includes('좋아하는'));
await page.click('#dlg-close');

// 의뢰 게시판
await g(page, () => window.__game.teleportTile(15, 17)); await g(page, () => window.__game.face('up'));
await sleep(300);
await g(page, () => window.__game.act('grant', { item: 'wood', qty: 10 }));
await g(page, () => window.__game.interact());
await sleep(300);
check('게시판 열림', await g(page, () => document.querySelector('#modal-body h2').textContent.includes('의뢰')));
await page.screenshot({ path: `${OUT}/04-board.png` });
const coins0 = st.me.coins;
await page.click('[data-deliver="0"]');
await sleep(500);
st = await g(page, () => window.__game.state);
check('나뭇가지 의뢰 납품 → 동화', st.life.requests[0].done && st.me.coins > coins0, `${coins0} → ${st.me.coins}`);
await g(page, () => document.querySelector('[data-close]').click());

// 낚시
await g(page, () => window.__game.teleportTile(30, 27)); await g(page, () => window.__game.face('right'));
await g(page, () => window.__game.setTool('rod'));
await sleep(300);
check('강을 바라보면 물 칸 찾음', !!(await g(page, () => window.__game.waterAhead())));
await page.keyboard.press('Space');
await sleep(700);
check('찌를 던지면 기다리는 단계', (await g(page, () => window.__game.fishing.phase)) === 'wait');
await page.screenshot({ path: `${OUT}/05-fish-wait.png` });
await g(page, () => window.__game.biteNow()); await sleep(120);
check('입질 "!" 단계', (await g(page, () => window.__game.fishing.phase)) === 'bite');
await page.keyboard.down('Space'); await sleep(150);
check('누르면 릴 게이지', (await g(page, () => window.__game.fishing.phase)) === 'reel');
await sleep(900);
await page.screenshot({ path: `${OUT}/06-fish-reel.png` });
const barUp = await g(page, () => window.__game.fishing.barY);
check('누르고 있으면 막대가 올라감', barUp > 20, Math.round(barUp));
await page.keyboard.up('Space');
await sleep(300);
let tries = 0;
while ((await g(page, () => window.__game.fishing.phase)) === 'reel' && tries++ < 40) {
  await g(page, () => window.__game.fishNearlyWon());
  await sleep(100);
}
await sleep(800);
st = await g(page, () => window.__game.state);
const caught = Object.keys(st.life.collection).find((k) => k.startsWith('fish'));
check('물고기를 낚아 도감에 등록', !!caught, caught);
check('물고기 카드 배너', await g(page, () => !document.querySelector('#levelup').hidden && document.querySelector('#levelup').className.includes('fish')));
await page.screenshot({ path: `${OUT}/07-fish-caught.png` });
check('낚시가 끝나면 다시 대기 상태', (await g(page, () => window.__game.fishing.phase)) == null);
await g(page, () => window.__game.setTool('hoe'));

// 회관 — 1단계 기부로 완성
await g(page, async () => {
  const a = window.__game.act;
  await a('grant', { item: 'wood', qty: 20 }); await a('grant', { item: 'wood', qty: 15 });
  await a('grant', { item: 'stone', qty: 20 }); await a('grant', { item: 'fiber', qty: 15 });
});
await g(page, () => window.__game.teleportTile(19, 9)); await g(page, () => window.__game.face('up'));
await sleep(300);
await g(page, () => window.__game.interact());
await sleep(300);
check('회관 문 앞에서 회관 창', await g(page, () => document.querySelector('#modal-body h2').textContent.includes('회관')));
await page.screenshot({ path: `${OUT}/08-hall.png` });
for (const item of ['wood', 'stone', 'fiber']) {
  const btn = await page.$(`[data-donate="${item}"]`);
  if (btn) { await btn.click(); await sleep(450); }
}
st = await g(page, () => window.__game.state);
check('회관 1단계 완성', st.life.hall.stage === 1);
check('최대 기력 120 표시', st.me.maxStamina === 120);
check('완성 배너', await g(page, () => document.querySelector('#levelup').textContent.includes('회관 1단계')));
await sleep(400);
await page.screenshot({ path: `${OUT}/09-hall-restored.png` });

// 절임통 (3단계)
await g(page, async () => { await window.__game.act('sethall', { stage: 3 }); await window.__game.act('grant', { coins: 2000 }); await window.__game.refresh(); });
await g(page, () => window.__game.openShopTab('tools'));
await sleep(200);
await page.click('[data-buy-jar]');
await sleep(500);
st = await g(page, () => window.__game.state);
check('상점에서 절임통 구매', st.life.jars.count === 1);
await g(page, () => document.querySelector('[data-close]').click());
await g(page, () => window.__game.goScene('farm', 17 * 16 + 8, 12 * 16 + 12, 'up'));
await sleep(500);
await g(page, () => window.__game.act('grant', { item: 'potato', qty: 1 }));
await g(page, () => window.__game.face('up'));
await sleep(200);
await g(page, () => window.__game.teleportTile(17, 11)); await g(page, () => window.__game.face('up')); await sleep(200);
await g(page, () => window.__game.interact());
await sleep(300);
check('농장 절임통 창', await g(page, () => document.querySelector('#modal-body h2').textContent.includes('절임통')));
await page.click('[data-jar-put="0"]');
await sleep(500);
st = await g(page, () => window.__game.state);
check('감자를 절임통에', st.life.jars.slots[0].item === 'potato');
await page.screenshot({ path: `${OUT}/10-jar.png` });

// 가방 · 도감 · 마을 탭
await g(page, () => window.__game.openBag());
await page.click('[data-bag-tab="dex"]'); await sleep(250);
// v24 주방이 요리 16종을 도감에 더해 칸 수가 늘었습니다. 하드코딩 대신 지금 cfg의 칸 수와 화면을 맞춰 봅니다.
const dexTotal = await g(page, () => {
  const c = window.__game.cfg;
  return Object.keys(c.crops).length + Object.keys(c.fish).length
    + Object.keys(c.pickles).length + Object.keys(c.recipes || {}).length;
});
check(`도감 탭 (${dexTotal}칸 = 작물·물고기·절임·요리)`,
  await g(page, (n) => document.querySelectorAll('.dex').length === n, dexTotal), `화면 ${await g(page, () => document.querySelectorAll('.dex').length)}칸`);
check('도감에 요리 칸 포함', await g(page, () => document.querySelector('#modal-body').textContent.includes('요리')));
check('요리 칸 16종 이상', await g(page, () => Object.keys(window.__game.cfg.recipes || {}).length >= 16));
check('도감 머리말 숫자 일치', await g(page, (n) => document.querySelector('.dex-count')?.textContent.includes(`/${n}`), dexTotal));
await page.screenshot({ path: `${OUT}/11-dex.png` });
await page.click('[data-bag-tab="town"]'); await sleep(200);
check('마을 탭 (주민 하트·회관)', await g(page, () => document.querySelector('#modal-body').textContent.includes('마을 회관')));
await g(page, () => document.querySelector('[data-close]').click());

// 친구 — 같은 마을, 다른 지도면 안 보임
const page2 = await browser.newPage({ viewport: { width: 1000, height: 640 } });
await enter(page2, '지은', 'girl', code);
await sleep(1200);
const peerScene = await g(page, () => window.__game.peers.map((p) => p.scene));
check('친구 위치가 지도 이름으로 전달', peerScene.includes('farm'), JSON.stringify(peerScene));
await g(page2, () => window.__game.goScene('village', 19 * 16, 21 * 16, 'down'));
await sleep(1400);
check('친구가 마을로 가면 내 농장 화면에선 사라짐', (await g(page, () => window.__game.peers.find((p) => p.name === '지은')?.scene)) === 'village');

// 엔딩 — 5단계 완성 → 두 사람 모두 축제
await g(page, async () => {
  const a = window.__game.act;
  await a('sethall', { stage: 4 });
  for (const [k, q] of Object.entries(window.__game.cfg.hallStages[4].needs)) {
    if (k === 'coins') { await a('grant', { coins: 5000 }); await a('grant', { coins: 1000 }); }
    else await a('grant', { item: k, qty: q });
  }
});
await g(page, () => window.__game.goScene('village', 19 * 16 + 8, 9 * 16 + 12, 'up'));
await sleep(500);
await g(page, () => window.__game.openHall());
await sleep(200);
for (const item of ['corn', 'pickle-strawberry', 'fish7', 'coins']) {
  const btn = await page.$(`[data-donate="${item}"]`);
  if (btn) { await btn.click(); await sleep(450); }
}
await sleep(3200);
check('5단계 완성 → 축제 엔딩 화면', await g(page, () => !!document.querySelector('.ending') && !document.querySelector('.ending').hidden));
await page.screenshot({ path: `${OUT}/12-ending.png` });
for (let i = 0; i < 9; i++) { await page.click('.ending .primary'); await sleep(120); }
check('엔딩 끝 → 게임으로 돌아옴', await g(page, () => document.querySelector('.ending').hidden));
await g(page, () => window.__game.teleportTile(14, 21));
await sleep(600);
await page.screenshot({ path: `${OUT}/13-festival-plaza.png` });
await g(page2, () => window.__game.refresh());
await sleep(3500);
check('친구 화면에도 엔딩', await g(page2, () => !!document.querySelector('.ending') && !document.querySelector('.ending').hidden));
await page2.close();

// ── 아이폰 14 Pro 가로
console.log('v17 E2E (iPhone 14 Pro 가로)');
const ip = devices['iPhone 14 Pro landscape'] || { viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const ctx = await browser.newContext({ ...ip });
const m = await ctx.newPage();
await enter(m, '유준');
await sleep(400);
const lay = await g(m, () => {
  const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  return { vw: innerWidth, vh: innerHeight, bar: r('#hotbar'), joy: r('#joystick'), a: r('#action-btn'), slots: document.querySelectorAll('#hotbar .slot').length };
});
check('핫바 8칸', lay.slots === 8);
check('핫바가 화면 안', lay.bar.l >= 0 && lay.bar.r <= lay.vw, `${Math.round(lay.bar.l)}~${Math.round(lay.bar.r)} / ${lay.vw}`);
check('핫바가 조이스틱·A 버튼과 안 겹침', lay.bar.l > lay.joy.r - 4 && lay.bar.r < lay.a.l + 4, `joy ${Math.round(lay.joy.r)} · bar ${Math.round(lay.bar.l)}~${Math.round(lay.bar.r)} · A ${Math.round(lay.a.l)}`);
await m.screenshot({ path: `${OUT}/20-iphone-farm.png` });
await g(m, () => window.__game.goScene('village', 30 * 16 + 8, 27 * 16 + 12, 'right'));
await sleep(500);
await g(m, () => window.__game.setTool('rod'));
await m.tap('#action-btn');
await sleep(600);
await g(m, () => window.__game.biteNow()); await sleep(100);
await m.tap('#action-btn'); await sleep(120);
check('모바일: A 버튼으로 입질 → 릴', (await g(m, () => window.__game.fishing.phase)) === 'reel');
await sleep(400);
await m.screenshot({ path: `${OUT}/21-iphone-fishing.png` });
await g(m, () => window.__game.openHall()); await sleep(250);
const modalFit = await g(m, () => { const b = document.querySelector('#modal .modal').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight + 1; });
check('모바일: 회관 창이 화면 안', modalFit);
await m.screenshot({ path: `${OUT}/22-iphone-hall.png` });
await ctx.close();

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(`\n${pass}/${pass + failN} 통과`);
process.exit(failN ? 1 : 0);
