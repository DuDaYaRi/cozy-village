// 포근한 마을 v18 — 조작감 1차 5종 E2E
//  ① 키 매핑 e.code (한글 IME · Shift 좌우 · blur 초기화)
//  ② 디바이스 픽셀 1회 반올림 · 카메라 즉시 추종 · 작은 맵 가운데
//  ③ 판정 박스 8×7 · 전 방향 모서리 보정 · 벽 붙기 · 집안 문(6,8)
//  ④ 꾹 누르기 0.62 연결 · 마지막 방향 우선 · 걷기 위상 · 조이스틱 8방향/2단 · 친구 위치 10Hz
//  ⑤ 제스처 뒤 오디오 · 발소리 프레임 동기/지면 4종 · 히트스톱/흔들림(물 주기 제외)
// 사용: sh tests/run-v17.sh tests/feel-v18.mjs   (wrangler 가 있으면 sh tests/run-local.sh tests/feel-v18.mjs)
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
const P = (page) => page.evaluate(() => ({ ...window.__game.G.player }));
/** 농장 가운데쯤, 상하좌우 4칸이 모두 트인 자리로 옮깁니다(카메라가 맵 끝에 걸리지 않게). */
async function openSpot(page) {
  return page.evaluate(() => {
    const g = window.__game;
    const free = (x, y) => !g.solidAt(x, y) && g.cfg.ground[y][x] !== ':';
    for (let y = 18; y <= 26; y++) for (let x = 14; x <= 22; x++) {
      let ok = true;
      for (let dy = -4; dy <= 4 && ok; dy++) for (let dx = -4; dx <= 4 && ok; dx++) if (!free(x + dx, y + dy)) ok = false;
      if (ok) { g.teleportTile(x, y); g.face('down'); return { x, y }; }
    }
    return null;
  });
}
const key = (page, type, k, code) => page.evaluate(([type, k, code]) => {
  window.dispatchEvent(new KeyboardEvent(type, { key: k, code, bubbles: true, cancelable: true }));
}, [type, k, code]);

// ── ⑤ 제스처 전에는 오디오를 만들지 않음 ───────────────
const { page: p1 } = await open();
{
  const before = await p1.evaluate(() => window.__game.audioState());
  check('⑤ 첫 입력 전에는 AudioContext 를 만들지 않음', !before.unlocked && before.ctx === null, JSON.stringify(before));
}
await enter(p1, '유준');
const code = await p1.evaluate(() => window.__game.state.village.code);
{
  const after = await p1.evaluate(() => window.__game.audioState());
  check('⑤ 첫 클릭 뒤 오디오 열림 + 마스터 컴프레서', after.unlocked && after.ctx !== null && after.master, JSON.stringify(after));
}

// ── ① 키 매핑 e.code ─────────────────────────────────
{
  await openSpot(p1);
  await sleep(150);
  const a = await P(p1);
  await key(p1, 'keydown', 'ㅈ', 'KeyW');           // 한글 입력 상태의 W
  await sleep(300);
  const b = await P(p1);
  await key(p1, 'keyup', 'ㅈ', 'KeyW');
  await sleep(150);
  const c = await P(p1);
  await sleep(200);
  const d = await P(p1);
  check('① 한글 IME(key=ㅈ, code=KeyW)로 위로 걸음', a.y - b.y > 12, `${(a.y - b.y).toFixed(1)}px`);
  check('① keyup(ㅈ) 뒤 멈춤', Math.abs(c.y - d.y) < 0.01);

  await key(p1, 'keydown', 'Process', 'KeyD');       // Windows Chrome IME 의 'Process'
  await sleep(300);
  const e = await P(p1);
  await key(p1, 'keyup', 'Process', 'KeyD');
  check('① key=Process, code=KeyD 로 오른쪽 걸음', e.x - d.x > 12, `${(e.x - d.x).toFixed(1)}px`);

  await openSpot(p1);
  await sleep(100);
  const f0 = await P(p1);
  await key(p1, 'keydown', 'Shift', 'ShiftRight');
  await key(p1, 'keydown', 'ㄴ', 'KeyS');
  await sleep(500);
  const f1 = await P(p1);
  await key(p1, 'keyup', 'ㄴ', 'KeyS');
  await key(p1, 'keyup', 'Shift', 'ShiftRight');
  const v = (f1.y - f0.y) / 0.5;
  check('① 오른쪽 Shift 로 달리기(≈92px/s)', v > 80, `${v.toFixed(0)}px/s`);

  await openSpot(p1);
  await key(p1, 'keydown', 'ㅇ', 'KeyD');
  await sleep(150);
  await p1.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(80);
  const g0 = await P(p1);
  await sleep(250);
  const g1 = await P(p1);
  check('① 창 포커스를 잃으면 눌림 상태 초기화(혼자 걷지 않음)', Math.abs(g1.x - g0.x) < 0.01 && !g1.moving);

  await key(p1, 'keydown', '@', 'Digit2');
  await sleep(50);
  const tool = await p1.evaluate(() => window.__game.G.tool);
  check('① 숫자 키도 code(Digit2)로 도구 선택', tool === 'water', tool);
  await p1.evaluate(() => window.__game.setTool('hand'));
}

// ── ② 카메라 · 디바이스 픽셀 ──────────────────────────
{
  // v20 — 화각이 24×14칸으로 넓어져 1280×800 기본 줌은 3 입니다. 줌 3에서는 36칸 폭 지도에서
  // 카메라가 팬할 여유가 9칸뿐이라 캐릭터가 화면 가장자리로 밀립니다(정상 동작).
  // 이 검사는 '카메라가 따라붙을 때 화면 속 위치가 흔들리지 않는가'이므로 줌 4에서 잽니다.
  await key(p1, 'keydown', '=', 'Equal');
  await sleep(120);
  await openSpot(p1);
  await sleep(150);
  await p1.keyboard.down('ArrowRight');
  await sleep(150);
  const xs = await p1.evaluate(() => new Promise((res) => {
    const g = window.__game, out = [];
    const tick = () => {
      const s = g.toScreen(g.G.player.x, g.G.player.y);
      out.push([s.x, s.y, g.G.player.x]);
      if (out.length < 40) requestAnimationFrame(tick); else res(out);
    };
    requestAnimationFrame(tick);
  }));
  await p1.keyboard.up('ArrowRight');
  const sx = xs.map((r) => r[0]), sy = xs.map((r) => r[1]);
  const moved = xs[xs.length - 1][2] - xs[0][2];
  const spread = Math.max(...sx) - Math.min(...sx) + Math.max(...sy) - Math.min(...sy);
  check('② 걷는 동안 화면 속 캐릭터 위치가 고정(떨림 0px)', moved > 10 && spread === 0, `이동 ${moved.toFixed(1)}px, 화면 흔들림 ${spread}px`);
  await sleep(60);
  const c0 = await p1.evaluate(() => ({ ...window.__game.cam }));
  await sleep(300);
  const c1 = await p1.evaluate(() => ({ ...window.__game.cam }));
  check('② 멈춘 뒤 카메라가 미끄러지지 않음', c0.x === c1.x && c0.y === c1.y, `${c0.x}→${c1.x}`);
  const dev = await p1.evaluate(() => window.__game.camDev);
  check('② 카메라 오프셋은 디바이스 픽셀 정수', Number.isInteger(dev.x) && Number.isInteger(dev.y), JSON.stringify(dev));

  const slot = await p1.evaluate(() => window.__game.state.me.slot);
  await p1.evaluate((s) => window.__game.joinHouse(s), slot);
  await p1.waitForFunction(() => window.__game.G.scene.startsWith('house'), null, { timeout: 3000 });
  await sleep(300);
  const h = await p1.evaluate(() => {
    const g = window.__game;
    const viewW = innerWidth / g.zoom, viewH = innerHeight / g.zoom;
    return { cam: { ...g.cam }, wantX: (12 * 16 - viewW) / 2, wantY: (9 * 16 - viewH) / 2 };
  });
  check('② 화면보다 작은 집안은 가운데 정렬', Math.abs(h.cam.x - h.wantX) < 0.01 && Math.abs(h.cam.y - h.wantY) < 0.01,
    `cam ${h.cam.x.toFixed(1)},${h.cam.y.toFixed(1)} / 기대 ${h.wantX.toFixed(1)},${h.wantY.toFixed(1)}`);

  // ③ 집안 문(6,8) — 3px 어긋난 채로 내려가도 밖으로 나감
  await p1.evaluate(() => { const g = window.__game; g.teleport(6 * 16 + 8 + 3, 6 * 16 + 12); });
  await p1.keyboard.down('ArrowDown');
  await p1.waitForFunction(() => window.__game.G.scene === 'farm', null, { timeout: 3000 }).catch(() => {});
  await p1.keyboard.up('ArrowDown');
  check('③ 집안 문(6,8) 통과 회귀 없음', (await p1.evaluate(() => window.__game.G.scene)) === 'farm');
  await sleep(400);
}

// ── ③ 충돌 ───────────────────────────────────────────
{
  const foot = await p1.evaluate(() => window.__game.FOOT);
  check('③ 판정 박스 8×7', foot.half * 2 === 8 && foot.up + foot.down === 7, JSON.stringify(foot));

  // 1칸 통로(양옆이 막힌 칸) 찾기 — 세로 통로 우선, 없으면 가로 통로. 농장에 없으면 마을에서 찾습니다.
  const gap = await p1.evaluate(() => {
    const g = window.__game;
    const find = () => {
      const S = (x, y) => g.solidAt(x, y);
      for (let y = 4; y < 52; y++) for (let x = 3; x < 44; x++) {
        if (!S(x, y) && S(x - 1, y) && S(x + 1, y) && !S(x, y - 1) && !S(x, y + 1) && !S(x + 1, y + 1) && !S(x, y + 2) && !S(x + 1, y + 2)) return { x, y, axis: 'v' };
      }
      for (let y = 4; y < 52; y++) for (let x = 3; x < 44; x++) {
        if (!S(x, y) && S(x, y - 1) && S(x, y + 1) && !S(x - 1, y) && !S(x + 1, y) && !S(x + 1, y + 1) && !S(x + 2, y) && !S(x + 2, y + 1)) return { x, y, axis: 'h' };
      }
      return null;
    };
    g.scene('farm');
    const a = find();
    if (a) return a;
    window.__game.goScene('village', 19 * 16 + 8, 21 * 16 + 12, 'up');
    return new Promise((r) => setTimeout(() => r(find()), 600));
  });
  const backFarm = () => p1.evaluate(() => window.__game.goScene('farm', 7 * 16 + 8, 12 * 16 + 12, 'down'));
  if (!gap) {
    // 장애물 배치가 드문 마을에서는 1칸 통로가 아예 없을 수 있습니다 — 이 항목은 배치에 따라 건너뜁니다.
    check('③ 1칸 통로 검사 건너뜀(이 마을에 통로 없음)', true, '배치 무작위');
  } else {
    // 7px 어긋난 자리에서 통로로 걸어 들어감 (v17: 박스 ±5 라 2px 이상 어긋나면 걸림)
    const ok = await p1.evaluate(async (gp) => {
      const g = window.__game;
      if (gp.axis === 'v') g.teleport(gp.x * 16 + 8 + 7, (gp.y + 1) * 16 + 12);
      else g.teleport((gp.x + 1) * 16 + 8, gp.y * 16 + 12 + 7);
      return g.canStand(g.G.player.x, g.G.player.y);
    }, gap);
    const k = gap.axis === 'v' ? 'ArrowUp' : 'ArrowLeft';
    await p1.keyboard.down(k);
    await sleep(900);
    await p1.keyboard.up(k);
    const f = await p1.evaluate(() => window.__game.tileOfFeet());
    const through = gap.axis === 'v' ? f.gy <= gap.y : f.gx <= gap.x;
    check(`③ 7px 어긋나도 1칸 통로 통과(${gap.axis === 'v' ? '세로' : '가로'} 통로 ${gap.x},${gap.y})`, ok && through, `발 ${f.gx},${f.gy}`);
    await backFarm();
    await sleep(400);
  }

  // 벽 붙기 — 오른쪽이 막힌 칸에서 오른쪽으로 걸으면 박스 오른쪽 끝이 벽에 0.05px 안으로 붙음
  const wall = await p1.evaluate(() => {
    const g = window.__game, S = (x, y) => g.solidAt(x, y);
    // 집(장애물이 생기지 않는 농장 위쪽) 왼쪽 벽부터 찾고, 없으면 농장 전체에서 찾습니다.
    for (let y = 3; y < 42; y++) for (let x = 3; x < 32; x++) {
      if (!S(x, y) && S(x + 1, y) && !S(x, y - 1) && !S(x, y + 1) && !S(x - 1, y) && !S(x + 1, y - 1) && !S(x + 1, y + 1)) return { x, y };
    }
    return null;
  });
  if (wall) {
    await p1.evaluate((w) => window.__game.teleport(w.x * 16 + 6, w.y * 16 + 12), wall);
    await p1.keyboard.down('ArrowRight');
    await sleep(500);
    await p1.keyboard.up('ArrowRight');
    const px = (await P(p1)).x;
    const gapPx = (wall.x + 1) * 16 - (px + foot.half);
    // canStand 는 경계에서 0.01px 여유를 둡니다(map.js) — 그 안쪽이면 '딱 붙음'
    check('③ 막힌 만큼만 붙어서 이동(벽과 틈 < 0.05px)', Math.abs(gapPx) < 0.05, `틈 ${gapPx.toFixed(3)}px`);
  } else check('③ 벽 붙기 시험 자리', false, '못 찾음');
}

// ── ④ 입력 다듬기 ─────────────────────────────────────
{
  await openSpot(p1);
  await p1.evaluate(() => window.__game.setTool('hand'));
  await sleep(200);
  const c0 = await p1.evaluate(() => window.__game.G.swingCount || 0);
  await p1.keyboard.down('Space');
  await sleep(1500);
  await p1.keyboard.up('Space');
  const c1 = await p1.evaluate(() => window.__game.G.swingCount || 0);
  // 손(0.30초) — v17 꾹 누르기 ≈ 0.30초 간격(1.5초에 5번), v18 은 0.62 지점 ≈ 0.19초 간격(7~8번)
  check('④ 꾹 누르기가 연타와 같은 0.62 지점에서 이어짐', c1 - c0 >= 7, `1.5초에 ${c1 - c0}번`);
  await sleep(400);

  await openSpot(p1);
  await sleep(100);
  const a = await P(p1);
  await p1.keyboard.down('ArrowLeft');
  await sleep(60);
  await p1.keyboard.down('ArrowRight');
  await sleep(300);
  const b = await P(p1);
  await p1.keyboard.up('ArrowRight');
  await sleep(300);
  const c = await P(p1);
  await p1.keyboard.up('ArrowLeft');
  check('④ 좌→우 동시: 나중에 누른 오른쪽으로 걸음', b.x > a.x + 10 && b.dir === 'right', `${a.x.toFixed(0)}→${b.x.toFixed(0)} ${b.dir}`);
  check('④ 오른쪽을 떼면 아직 누른 왼쪽으로', c.x < b.x - 10 && c.dir === 'left', `${b.x.toFixed(0)}→${c.x.toFixed(0)} ${c.dir}`);

  await sleep(300);
  const i0 = (await P(p1)).anim;
  await sleep(500);
  const i1 = (await P(p1)).anim;
  check('④ 멈춰 있는 동안 걷기 위상이 돌지 않음', i0 === i1, `${i0}→${i1}`);
  const first = await p1.evaluate(() => new Promise((res) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown' }));
    const g = window.__game;
    const tick = () => { if (g.G.player.moving) res(g.G.player.anim); else requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }));
  await key(p1, 'keyup', 'ArrowDown', 'ArrowDown');
  check('④ 출발하는 첫 프레임은 걸음 프레임 1', first === 1, String(first));

  // 조이스틱 8방향 · 2단 속도
  await openSpot(p1);
  await sleep(100);
  const j0 = await P(p1);
  await p1.evaluate(() => window.__game.setJoy(Math.cos(Math.PI / 12), Math.sin(Math.PI / 12))); // 15° → 0°
  await sleep(500);
  const j1 = await P(p1);
  check('④ 조이스틱 15°는 수평으로 맞춤(세로 이동 0)', Math.abs(j1.y - j0.y) < 0.01 && j1.x - j0.x > 20, `dx ${(j1.x - j0.x).toFixed(1)} dy ${(j1.y - j0.y).toFixed(2)}`);
  // 측정 사이에 낀 프레임이 섞이지 않게, 멈춘 상태에서 재고 멈춘 상태에서 끝냅니다.
  await p1.evaluate(() => window.__game.setJoy(0, 0));
  await sleep(100);
  const j1b = await P(p1);
  await p1.evaluate(() => window.__game.setJoy(0.7, 0.7));
  await sleep(400);
  await p1.evaluate(() => window.__game.setJoy(0, 0));
  await sleep(100);
  const j2 = await P(p1);
  check('④ 대각선은 두 축이 같은 양', j2.x - j1b.x > 10 && Math.abs((j2.x - j1b.x) - (j2.y - j1b.y)) < 0.01, `dx ${(j2.x - j1b.x).toFixed(2)} dy ${(j2.y - j1b.y).toFixed(2)}`);
  await p1.evaluate(() => window.__game.setJoy(0, 0));
  await openSpot(p1);
  await sleep(100);
  const s0 = await p1.evaluate(() => ({ ...window.__game.G.player }));
  await p1.evaluate(() => window.__game.setJoy(-0.35, 0));
  await sleep(1000);
  const s1 = await p1.evaluate(() => ({ ...window.__game.G.player }));
  await p1.evaluate(() => window.__game.setJoy(0, 0));
  const vx = (s0.x - s1.x);
  const animRate = s1.anim - 1;   // 출발 때 1 에서 시작
  check('④ 조이스틱을 조금 밀면 절반 속도(≈33px/s)', vx > 28 && vx < 38, `${vx.toFixed(1)}px/s`);
  check('④ 걷기 애니 속도가 이동 속도에 맞춤(≈3.9프레임/s)', animRate > 3.2 && animRate < 4.6, `${animRate.toFixed(2)}`);
}

// ── ⑤ 발소리 · 지면 · 타격감 ──────────────────────────
{
  await openSpot(p1);
  await sleep(150);
  const st0 = await p1.evaluate(() => window.__game.G.stepCount || 0);
  await p1.keyboard.down('ArrowUp');
  await sleep(1020);
  await p1.keyboard.up('ArrowUp');
  const info = await p1.evaluate(() => ({ n: window.__game.G.stepCount || 0, last: window.__game.G.lastStep }));
  const steps = info.n - st0;
  check('⑤ 발소리가 걷기 프레임 0·2번에 맞춰 남(1초에 약 4번)', steps >= 3 && steps <= 5 && [0, 2].includes(info.last.frame), `${steps}번, 마지막 프레임 ${info.last.frame}`);
  check('⑤ 풀밭 발소리', info.last.surface === 'grass', info.last.surface);
  const surf = await p1.evaluate(() => {
    const g = window.__game;
    const at = (gx, gy) => g.surfaceAt(gx * 16 + 8, gy * 16 + 12);
    return { path: at(7, 20) };
  });
  check('⑤ 흙길·돌길(:) 은 돌 발소리', surf.path === 'stone', surf.path);

  // 괭이로 밭 갈기 → 그 칸은 흙
  await openSpot(p1);
  await p1.evaluate(() => { const g = window.__game; g.setTool('hoe'); g.G.hitStopUntil = 0; });
  const tgt = await p1.evaluate(() => window.__game.targetTile());
  await p1.evaluate(() => window.__game.useTool());
  await sleep(600);
  const tilled = await p1.evaluate((t) => ({ s: window.__game.surfaceAt(t.gx * 16 + 8, t.gy * 16 + 12), hs: window.__game.G.hitStopUntil }), tgt);
  check('⑤ 갈아 둔 밭은 흙 발소리', tilled.s === 'dirt', tilled.s);
  check('⑤ 괭이 타격에 히트스톱', tilled.hs > 0);

  // 돌 치기 — 히트스톱 50ms 동안 스윙이 멈추고 2px 흔들림
  const o = await p1.evaluate(() => {
    const g = window.__game;
    const o = g.state.obstacles.find((x) => x.kind === 'stone' && !g.state.obstacles.some((y) => y.gx === x.gx && y.gy === x.gy - 1) && !g.solidAt(x.gx, x.gy - 1));
    if (!o) return null;
    g.teleportTile(o.gx, o.gy - 1); g.face('down'); g.G.hitStopUntil = 0; g.G.shake = null;
    return o;
  });
  if (o) {
    const hs = await p1.evaluate(() => new Promise((res) => {
      const g = window.__game;
      g.useTool();
      const tick = () => {
        if (g.G.hitStopUntil > performance.now()) {
          const p0 = g.swingProgress();
          setTimeout(() => res({ left: g.G.hitStopUntil - performance.now() + 20, p0, p1: g.swingProgress(), amp: g.G.shake && g.G.shake.amp }), 20);
        } else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }));
    check('⑤ 돌을 치면 히트스톱 동안 스윙이 멈춤', Math.abs(hs.p1 - hs.p0) < 1e-6 && hs.left > 15, `진행 ${hs.p0.toFixed(3)}→${hs.p1.toFixed(3)}`);
    check('⑤ 돌·나무는 2px 흔들림', hs.amp === 2, String(hs.amp));
  } else check('⑤ 돌 타격 시험', false, '돌을 못 찾음');

  // 물 주기(헛 물주기)에는 타격감 없음
  await sleep(600);
  await openSpot(p1);
  await p1.evaluate(() => { const g = window.__game; g.setTool('water'); g.G.hitStopUntil = 0; g.G.shake = null; g.useTool(); });
  await sleep(700);
  const w = await p1.evaluate(() => ({ hs: window.__game.G.hitStopUntil, sh: window.__game.G.shake }));
  check('⑤ 물 주기에는 히트스톱·흔들림 없음', w.hs === 0 && !w.sh);
  const wood = await p1.evaluate(() => { const g = window.__game; g.scene('village'); const s = g.surfaceAt(33 * 16 + 8, 22 * 16 + 12); g.scene('farm'); return s; });
  check('⑤ 마을 돌다리(B)는 나무 발소리', wood === 'wood', wood);
}

// ── ④ 친구 위치 10Hz + 보간 ───────────────────────────
{
  const { page: p2 } = await open();
  const frames = [];
  p2.on('websocket', (ws) => ws.on('framereceived', (f) => {
    const s = typeof f.payload === 'string' ? f.payload : '';
    if (s.includes('"t":"pos"')) frames.push(Date.now());
  }));
  await enter(p2, '지은', code);
  await sleep(1500);
  await openSpot(p1);
  await sleep(1200);
  const t0 = Date.now();
  await p1.keyboard.down('ArrowRight');
  await sleep(1000);
  await p1.keyboard.up('ArrowRight');
  const n = frames.filter((t) => t >= t0 + 50 && t <= t0 + 1000).length;
  check('④ 걷는 동안 친구에게 위치를 10Hz 로 보냄', n >= 7, `1초에 ${n}번`);
  await sleep(600);
  const gapPx = await p2.evaluate(() => {
    const me = window.__game.peers[0];
    return me ? Math.hypot(me.rx - me.x, me.ry - me.y) : 999;
  });
  check('④ 멈추면 친구 화면에서도 0.6초 안에 제자리로 따라옴', gapPx < 0.5, `${gapPx.toFixed(2)}px`);
}

check('콘솔 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
await browser.close();
if (passed !== results.length) process.exit(1);
