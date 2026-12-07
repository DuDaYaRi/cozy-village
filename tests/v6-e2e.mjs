// 포근한 마을 v6 — 브라우저 E2E (PC · 모바일 · 2인 협동 · 스크린샷)
// 사용: sh tests/run-local.sh tests/v6-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v1';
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
async function openDesktop(label) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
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

// ── 1. 유준으로 시작 ─────────────────────────────
const { ctx: c1, page: p1 } = await openDesktop('pogun1');
check('입장 화면 프리셋 유준/지은', await p1.locator('#char-pick em').allTextContents().then((a) => a.join(',') === '유준,지은'));
check('기본 이름 유준', (await p1.inputValue('#name-input')) === '유준');
await shot(p1, '00-intro');
await enter(p1, '유준');

const g0 = await p1.evaluate(() => ({
  code: window.__game.state.village.code,
  npcs: window.__game.npcs.length,
  obs: window.__game.state.obstacles.length,
  plots: window.__game.state.plots.length,
  me: window.__game.state.me,
}));
check('게임 입장 · HUD 표시', !!g0.me);
check('주민 3명 · 장애물 배치', g0.npcs === 3 && g0.obs >= 40, `주민 ${g0.npcs} · 장애물 ${g0.obs}`);
check('유준 검은 옷 프리셋', g0.me.character === 'boy');
const villageCode = g0.code;

// ── 2. 농장 개간 · 농사 ──────────────────────────
// 농장에서 가장 우거진 곳으로 이동
await p1.evaluate(() => {
  const g = window.__game;
  const obs = g.state.obstacles;
  let best = { x: 18, y: 22 }, bc = -1;
  for (let y = 14; y < 30; y += 2) {
    for (let x = 5; x < 29; x += 2) {
      const c = obs.filter((o) => Math.abs(o.gx - x) < 8 && Math.abs(o.gy - y) < 5).length;
      if (c > bc) { bc = c; best = { x, y }; }
    }
  }
  g.teleportTile(best.x, best.y);
});
await p1.waitForTimeout(600);
await shot(p1, '01-farm-overview');

// 앞 칸(아래) 밭 갈기
const farm = await p1.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(16, 16);
  g.face('down');
  g.setTool('hoe');
  const before = g.state.obstacles.length;
  const near = g.state.obstacles
    .filter((o) => o.gx >= 4 && o.gx <= 30 && o.gy >= 14 && o.gy <= 31)
    .sort((a, b) => Math.hypot(a.gx - 18, a.gy - 23) - Math.hypot(b.gx - 18, b.gy - 23))[0];
  if (near) await g.act('clear', { gx: near.gx, gy: near.gy });
  return { before, after: g.state.obstacles.length, kind: near && near.kind };
});
check('장애물 개간', farm.before - farm.after === 1, `${farm.kind} · ${farm.before} → ${farm.after}`);

// 밭 6칸 갈고 순무·감자 심고 물 주기
const farmed = await p1.evaluate(async () => {
  const g = window.__game;
  const tiles = [[16, 17], [17, 17], [18, 17], [16, 18], [17, 18], [18, 18]];
  const made = [];
  for (const [x, y] of tiles) {
    await g.act('clear', { gx: x, gy: y });
    const r = await g.act('till', { gx: x, gy: y });
    if (r) made.push([x, y]);
  }
  const seedA = g.state.inventory['seed-turnip'] ? 'seed-turnip' : 'seed-potato';
  for (let i = 0; i < made.length; i++) {
    const seed = i < 3 ? seedA : (g.state.inventory['seed-potato'] ? 'seed-potato' : seedA);
    await g.act('plant', { gx: made[i][0], gy: made[i][1], seed });
  }
  for (const [x, y] of made.slice(0, 4)) await g.act('water', { gx: x, gy: y });
  return { made, plots: g.state.plots.length, stamina: g.state.me.stamina };
});
check('밭 6칸 갈기·심기', farmed.plots >= 6, `밭 ${farmed.plots}칸`);
check('기력 소모', farmed.stamina < 100, String(farmed.stamina));

// 성장 단계 보기 — 자라게 한 뒤
await p1.evaluate(async () => {
  const g = window.__game;
  await g.act('growall');
  await g.act('water', { gx: 16, gy: 17 });
  await g.act('water', { gx: 17, gy: 17 });
  g.teleportTile(16, 16);
  g.face('down');
  g.setTool('hand');
});
await p1.waitForTimeout(500);
await shot(p1, '02-crop-stages');

// ── 2-1. 접속 중에는 시계가 흐름 ─────────────────
const clock1 = await p1.evaluate(() => window.__game.clockMinute());
await p1.waitForTimeout(2500);
const clock2 = await p1.evaluate(() => window.__game.clockMinute());
check('접속 중에는 게임 시계가 흐름', clock2 > clock1 + 1.5, `${clock1.toFixed(1)} → ${clock2.toFixed(1)}분`);

// ── 3. 도구 조준 하이라이트 + 휘두르기 ───────────
await p1.evaluate(() => {
  const g = window.__game;
  g.teleportTile(20, 20);
  g.face('down');
  g.setTool('hoe');
  g.useTool();
});
await p1.waitForTimeout(120);
await shot(p1, '03-tool-target-swing');
const swing = await p1.evaluate(() => ({
  swinging: window.__game.G.swing > 0,
  plots: window.__game.state.plots.length,
}));
check('도구 휘두르기 모션', swing.swinging);

// ── 4. 보행 4프레임 연속 컷 ─────────────────────
await p1.evaluate(() => {
  const g = window.__game;
  g.teleportTile(40, 24);
  g.face('right');
});
await p1.waitForTimeout(300);
const frames = [];
await p1.keyboard.down('ArrowRight');
for (let i = 0; i < 4; i++) {
  await p1.waitForFunction((idx) => Math.floor(window.__game.G.player.anim * 1.12) % 4 === idx, i, { timeout: 4000 }).catch(() => {});
  frames.push(await p1.screenshot());
  if (i < 3) await p1.waitForTimeout(90);
}
await p1.keyboard.up('ArrowRight');
for (let i = 0; i < frames.length; i++) fs.writeFileSync(`${SHOT}/walk-${i}.png`, frames[i]);
const walkFrames = await p1.evaluate(() => {
  const a = window.__game.G.player.anim;
  return { anim: a, moving: window.__game.G.player.moving };
});
check('보행 4프레임 캡처', frames.length === 4, `anim ${walkFrames.anim.toFixed(2)}`);

// ── 5. 각자 집 · 출하 상자 ──────────────────────
await p1.evaluate(() => {
  const g = window.__game;
  g.teleportTile(10, 10);
  g.face('up');
});
await p1.waitForTimeout(500);
await shot(p1, '04-houses-bin');

// 출하: 나뭇가지 팔기
const shipped = await p1.evaluate(async () => {
  const g = window.__game;
  await g.act('grant', { item: 'turnip', qty: 3 });
  const r = await g.act('ship', { item: 'turnip', qty: 3 });
  return { total: g.state.shipmentTotal, ok: !!r };
});
check('출하 상자에 작물 넣기', shipped.ok && shipped.total > 0, `대기 ${shipped.total} G`);

// ── 6. 마을 · NPC 시간대 이동 ────────────────────
await p1.evaluate(async () => {
  const g = window.__game;
  await g.setClock(782); // 13:02 — 모모가 다리에서 광장으로 걸어옵니다
  g.teleportTile(40, 21);
});
await p1.waitForTimeout(300);
const beforeNpc = await p1.evaluate(() => window.__game.npcs.map((n) => ({ id: n.id, x: Math.round(n.x), y: Math.round(n.y), spot: n.spot })));
await p1.waitForFunction(() => {
  const n = window.__game.npcs.find((x) => x.id === 'momo');
  return n.moving && n.x < 48 * 16 && n.x > 42 * 16;
}, null, { timeout: 20000 }).catch(() => {});
await p1.waitForTimeout(500);
const afterNpc = await p1.evaluate(() => window.__game.npcs.map((n) => ({ id: n.id, x: Math.round(n.x), y: Math.round(n.y), spot: n.spot, moving: n.moving })));
const movedNpc = afterNpc.find((n) => ['momo', 'bori'].includes(n.id) && n.moving);
check('NPC가 시간대에 맞춰 이동', !!movedNpc && beforeNpc.length === 3,
  movedNpc ? `${movedNpc.id} ${movedNpc.spot} 방향으로 이동 중` : JSON.stringify(afterNpc));
await shot(p1, '05-village-npc');

// NPC 대화
const talked = await p1.evaluate(async () => {
  const g = window.__game;
  const n = g.npcs.find((x) => x.id === 'dal');
  g.teleportTile(Math.floor(n.x / 16), Math.floor((n.y - 8) / 16) + 1);
  g.face('up');
  await new Promise((r) => setTimeout(r, 200));
  g.interact();
  return { open: !document.getElementById('dialogue').hidden, text: document.getElementById('dlg-text').textContent };
});
check('NPC 대화 열림', talked.open && talked.text.length > 5, talked.text.slice(0, 24));

// ── 7. 잠자기 · 출하 정산 ────────────────────────
const morning = await p1.evaluate(async () => {
  const g = window.__game;
  g.joinHouse(0);
  await new Promise((r) => setTimeout(r, 300));
  g.teleport(2.9 * 16, 5.6 * 16);
  g.face('up');
  await g.sleep();
  await new Promise((r) => setTimeout(r, 900));
  return {
    day: g.state.day,
    clockDay: g.CLK.day,
    morningOpen: !document.getElementById('morning').hidden,
    body: document.getElementById('morning-body').textContent,
    scene: g.G.scene,
  };
});
check('침대에서 자고 다음 날 아침', morning.day === 2 && morning.clockDay === 2 && morning.morningOpen, `${morning.day}일차`);
check('출하 정산 화면', /G/.test(morning.body), morning.body.slice(0, 40));
await shot(p1, '06-morning-settlement');
await p1.click('#morning-ok');
await p1.evaluate(() => window.__game.joinHouse(0));

// ── 8. 2인 협동 · 함께 자기 ──────────────────────
const { ctx: c2, page: p2 } = await openDesktop('pogun2');
await p2.goto(BASE, { waitUntil: 'networkidle' });
await p2.waitForTimeout(400);
await p2.click('.tab[data-tab="join"]');
await p2.fill('#code-input', villageCode);
await p2.fill('#name-input', '지은');
await p2.click('#char-pick .pick[data-char="girl"]');
await p2.click('#enter-btn');
await p2.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await p2.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
await p2.waitForTimeout(1200);

const coop = await p2.evaluate(() => ({
  players: window.__game.state.players.length,
  me: window.__game.state.me.character, slot: window.__game.state.me.slot,
  plots: window.__game.state.plots.length,
}));
check('지은으로 2인 입장', coop.players === 2 && coop.me === 'girl' && coop.slot === 1, JSON.stringify(coop));
const newPlot = await p1.evaluate(async () => {
  const g = window.__game;
  const obs = new Set(g.state.obstacles.map((o) => o.gx + ',' + o.gy));
  const plots = new Set(g.state.plots.map((p) => p.gx + ',' + p.gy));
  let picked = null;
  for (let gy = 14; gy < 31 && !picked; gy++) {
    for (let gx = 5; gx < 31 && !picked; gx++) {
      if (g.cfg.ground[gy][gx] !== '.') continue;
      if (obs.has(gx + ',' + gy) || plots.has(gx + ',' + gy)) continue;
      if (Math.abs(gx - 29) < 4 && Math.abs(gy - 24) < 4) continue;
      picked = { gx, gy };
    }
  }
  if (!picked) return null;
  g.teleportTile(picked.gx, picked.gy - 1);
  g.face('down');
  g.setTool('hoe');
  const r = await g.act('till', { gx: picked.gx, gy: picked.gy });
  return r ? picked : null;
});
await p1.waitForTimeout(600);
const shared = await p2.evaluate(async (pt) => {
  await window.__game.refresh();
  return window.__game.state.plots.some((p) => p.gx === pt.gx && p.gy === pt.gy);
}, newPlot);
check('공용 농장에 친구가 판 밭이 보임', !!shared, JSON.stringify(newPlot));
const peers = await p1.evaluate(() => window.__game.peers.map((p) => p.name));
check('서로의 캐릭터가 보임', peers.includes('지은'), JSON.stringify(peers));

// 두 사람 함께 자기: 한 명이 먼저 자면 기다림
const dream = await p1.evaluate(async () => {
  const g = window.__game;
  if (g.G.scene !== 'house:0') g.joinHouse(0);
  await new Promise((r) => setTimeout(r, 300));
  g.teleport(2.9 * 16, 5.6 * 16);
  await g.sleep();
  await new Promise((r) => setTimeout(r, 900));
  return { dream: g.G.dream, day: g.state.day, dreamText: document.querySelector('.dream-box p')?.textContent || '' };
});
check('친구가 접속 중이면 잠자기 대기', dream.dream && dream.day === 2, dream.dreamText);
await shot(p1, '07-sleep-waiting');
await p2.evaluate(async () => {
  const g = window.__game;
  g.joinHouse(1);
  await new Promise((r) => setTimeout(r, 300));
  g.teleport(2.9 * 16, 5.6 * 16);
  await g.sleep();
});
await p1.waitForTimeout(2000);
const day3 = await p1.evaluate(() => ({
  day: window.__game.state.day,
  clockDay: window.__game.CLK.day,
  morning: !document.getElementById('morning').hidden,
  dream: window.__game.G.dream,
}));
check('둘 다 자면 함께 다음 날', day3.day === 3 && day3.clockDay === 3 && day3.morning && !day3.dream, `${day3.day}일차`);
for (const page of [p1, p2]) {
  if (await page.isVisible('#morning')) await page.click('#morning-ok');
}

// ── 9. 모바일 ────────────────────────────────────
const cm = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const pm = await cm.newPage();
watch(pm, 'mobile');
await pm.goto(BASE, { waitUntil: 'networkidle' });
await pm.waitForTimeout(500);
await pm.fill('#name-input', '유준');
await pm.click('#enter-btn');
await pm.waitForSelector('#hud:not([hidden])', { timeout: 8000 });
await pm.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
await pm.waitForTimeout(600);
await pm.evaluate(async () => {
  const g = window.__game;
  g.teleportTile(22, 24);
  g.face('down');
  g.setTool('hoe');
  await g.act('till', { gx: 22, gy: 25 });
  await g.act('plant', { gx: 22, gy: 25, seed: 'seed-turnip' });
});
await pm.waitForTimeout(600);
const mobileUI = await pm.evaluate(() => ({
  pad: !document.getElementById('mobile-pad').hidden,
  joy: !!document.getElementById('joystick').offsetParent,
  action: !!document.getElementById('action-btn').offsetParent,
  slots: document.querySelectorAll('#hotbar .slot').length,
  intro: document.getElementById('intro').hidden,
}));
check('모바일 조이스틱·A 버튼·핫바', mobileUI.pad && mobileUI.joy && mobileUI.action && mobileUI.slots === 7, JSON.stringify(mobileUI));
// 조이스틱을 오른쪽으로 밀어 실제로 걷는지
const beforeJoy = await pm.evaluate(() => window.__game.G.player.x);
const jb = await pm.locator('#joystick').boundingBox();
await pm.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
await pm.mouse.down();
await pm.mouse.move(jb.x + jb.width / 2 + 40, jb.y + jb.height / 2, { steps: 4 });
await pm.waitForTimeout(700);
await pm.mouse.up();
const afterJoy = await pm.evaluate(() => window.__game.G.player.x);
check('모바일 조이스틱으로 이동', afterJoy > beforeJoy + 8, `${beforeJoy.toFixed(0)} → ${afterJoy.toFixed(0)}`);
await shot(pm, '08-mobile');

// ── 10. 소리 토글 ────────────────────────────────
await p1.keyboard.press('Escape');
if (await p1.isVisible('#morning')) await p1.click('#morning-ok');
await p1.waitForTimeout(200);
await p1.click('#mute-btn');
const muteTxt = await p1.textContent('#mute-btn');
check('음소거 토글', muteTxt === '✕');
await p1.click('#mute-btn');

// ── 결과 ────────────────────────────────────────
console.log('\n콘솔 오류:', errors.length ? errors.slice(0, 6) : '없음');
if (errors.length) check('콘솔 오류 없음', false, errors[0]);
else check('콘솔 오류 없음', true);
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
await browser.close();
if (passed !== results.length) process.exit(1);
