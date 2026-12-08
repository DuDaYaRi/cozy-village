// 포근한 마을 v7 — 브라우저 E2E (좌우 방향 · 4프레임 보행 · 가로 모바일 · 2인 협동)
// 사용: sh tests/run-local.sh tests/v6-e2e.mjs
import { chromium } from '/workspace/downloads/kim-eundong-cf/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const SHOT = process.env.SHOT || '/workspace/downloads/cozy-village-pixel-v2';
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

// ── 4. 좌우 방향 · 4프레임 보행 ─────────────────
// (a) 스프라이트 픽셀 검사: 오른쪽은 왼쪽의 정확한 반전, 얼굴은 걷는 쪽을 봅니다
const art = await p1.evaluate(() => {
  const CH = window.__game.chars;
  let mirrorOk = true, mirrorBad = '';
  for (const key of ['boy', 'girl']) {
    for (const f of [0, 1, 2, 3]) {
      const L = CH[key].left[f], R = CH[key].right[f];
      const dl = L.getContext('2d').getImageData(0, 0, L.width, L.height).data;
      const dr = R.getContext('2d').getImageData(0, 0, R.width, R.height).data;
      for (let y = 0; y < L.height; y++) {
        for (let x = 0; x < L.width; x++) {
          const i = (y * L.width + x) * 4;
          const j = (y * L.width + (L.width - 1 - x)) * 4;
          for (let k = 0; k < 4; k++) {
            if (Math.abs(dl[i + k] - dr[j + k]) > 4) { mirrorOk = false; mirrorBad = `${key} f${f} (${x},${y})`; }
          }
        }
      }
    }
  }
  // 머리(눈·볼) 영역에서 살색 픽셀이 어느 쪽에 많은지 = 얼굴이 향한 쪽
  const skinSide = (cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let l = 0, r = 0;
    for (let y = 7; y <= 14; y++) {
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        const [R, G, B, A] = [d[i], d[i + 1], d[i + 2], d[i + 3]];
        if (!A) continue;
        const skin = R > 225 && G > 175 && G < 238 && B > 145 && B < 218 && R > G && G > B;
        if (!skin) continue;
        if (x < cv.width / 2) l++; else r++;
      }
    }
    return { l, r };
  };
  const sizes = { w: CH.boy.down[0].width, h: CH.boy.down[0].height };
  const walkDiff = [];
  for (const key of ['boy', 'girl']) {
    for (const dir of ['down', 'up', 'left', 'right']) {
      const sig = (cv) => {
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        return Array.from(d).join(',');
      };
      const uniq = new Set([0, 1, 2, 3].map((f) => sig(CH[key][dir][f])));
      walkDiff.push(`${dir}:${uniq.size}`);
    }
  }
  // 1px 어두운 외곽선: 실루엣 바깥 테두리(줄마다 양 끝 칸 + 첫 줄)가 어두운지
  const outlineStats = [];
  for (const key of ['boy', 'girl']) {
    for (const dir of ['down', 'up', 'left', 'right']) {
      for (const f of [0, 1, 3]) {
        const cv = CH[key][dir][f];
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        const on = (x, y) => (x < 0 || y < 0 || x >= cv.width || y >= cv.height ? 0 : d[(y * cv.width + x) * 4 + 3]);
        let edge = 0, dark = 0;
        for (let y = 0; y < cv.height; y++) {
          const xs = [];
          for (let x = 0; x < cv.width; x++) if (on(x, y)) xs.push(x);
          if (!xs.length) continue;
          for (const x of [xs[0], xs[xs.length - 1]]) {
            const i = (y * cv.width + x) * 4;
            edge++;
            if (d[i] + d[i + 1] + d[i + 2] < 470) dark++;
          }
        }
        outlineStats.push(`${key}.${dir}.${f}:${Math.round((dark / edge) * 100)}`);
      }
    }
  }
  // 비율: 머리(0~12) · 몸통(14~21) · 다리(22~31)
  const prof = (cv) => {
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    const rows = [];
    for (let y = 0; y < cv.height; y++) {
      let n = 0;
      for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3]) n++;
      rows.push(n);
    }
    return rows;
  };
  const rows = prof(CH.boy.down[0]);
  const widest = rows.indexOf(Math.max(...rows));
  const proportions = { topFilled: rows[0] > 0, bottomFilled: rows[rows.length - 1] > 0, widest, legs: rows[26], head: rows[6], headW: rows[8], bodyW: rows[16] };

  // 발바닥 · 좌우 중심 정렬
  const feet = [];
  let feetOk = true;
  for (const key of ['boy', 'girl']) {
    for (const dir of ['down', 'up', 'left', 'right']) {
      for (let f = 0; f < 4; f++) {
        const cv = CH[key][dir][f];
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let bottom = -1, minX = 1e9, maxX = -1;
        for (let y = 0; y < cv.height; y++) {
          for (let x = 0; x < cv.width; x++) {
            if (!d[(y * cv.width + x) * 4 + 3]) continue;
            bottom = Math.max(bottom, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          }
        }
        const cx = (minX + maxX) / 2;
        const ok = bottom === cv.height - 1 && Math.abs(cx - cv.width / 2) <= 3;
        if (!ok) feetOk = false;
        feet.push(`${key}.${dir}.${f}:bottom${bottom}/cx${Math.round(cx)}`);
      }
    }
  }
  // 옆모습 비대칭도 — 좌우 반전과 다른 픽셀 비율(%)
  const asym = [];
  for (const key of ['boy', 'girl']) {
    const cv = CH[key].left[1];
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let diff = 0, on = 0;
    for (let y = 0; y < cv.height; y++) {
      for (let x = 0; x < cv.width; x++) {
        const i = (y * cv.width + x) * 4;
        const j = (y * cv.width + (cv.width - 1 - x)) * 4;
        if (d[i + 3] || d[j + 3]) on++;
        if (d[i + 3] !== d[j + 3]) diff++;
      }
    }
    asym.push(`${key}:${Math.round((diff / Math.max(1, on)) * 100)}`);
  }
  return {
    sizes, mirrorOk, mirrorBad, outlineStats, feetOk,
    feetDetail: feet.filter((s) => !/bottom79/.test(s)).slice(0, 3).join(' ') || '모두 정렬',
    asym, walkDiff,
  };
});
check('캐릭터 이미지 시트 셀 64×80 (v10)', art.sizes.w === 64 && art.sizes.h === 80, `${art.sizes.w}×${art.sizes.h}`);
check('모든 프레임 발바닥이 셀 바닥(79행)에 맞고 좌우 중심이 셀 가운데 ±3px',
  art.feetOk, art.feetDetail);
check('모든 스프라이트에 어두운 1px 외곽선 (경계 85% 이상)',
  art.outlineStats.every((s) => Number(s.split(':')[1]) >= 85),
  `최저 ${Math.min(...art.outlineStats.map((s) => Number(s.split(':')[1])))}% · ${art.outlineStats.length}개 검사`);
check('좌우 스프라이트가 정확한 거울상', art.mirrorOk, art.mirrorOk ? '' : art.mirrorBad);
check('옆모습 스프라이트가 좌우 비대칭 (진짜 옆얼굴)',
  art.asym.every((s) => Number(s.split(':')[1]) >= 12), art.asym.join(' '));
check('정면·후면·측면 모두 4프레임이 서로 다름',
  art.walkDiff.every((s) => Number(s.split(':')[1]) === 4), art.walkDiff.join(' '));

// (b) 실제 이동 방향 = 보는 방향
await p1.evaluate(() => { window.__game.teleportTile(40, 24); window.__game.face('down'); });
await p1.waitForTimeout(200);
await p1.keyboard.down('ArrowLeft');
await p1.waitForTimeout(450);
const dirLeft = await p1.evaluate(() => window.__game.G.player.dir);
await p1.keyboard.up('ArrowLeft');
await p1.keyboard.down('ArrowRight');
await p1.waitForTimeout(450);
const dirRight = await p1.evaluate(() => window.__game.G.player.dir);
await p1.keyboard.up('ArrowRight');
check('왼쪽 이동 = 왼쪽을 봄', dirLeft === 'left', dirLeft);
check('오른쪽 이동 = 오른쪽을 봄', dirRight === 'right', dirRight);

// (c) 화면에 그려진 픽셀이 좌우 정확히 반대인지 (캔버스에서 직접 확인)
const mirrorDiff = await p1.evaluate(() => {
  const g = window.__game;
  // 스프라이트가 실제로 차지하는 영역만 비교합니다 (배경 잔디는 좌우 대칭이 아님)
  const sc = g.chars.boy.left[1];
  const sd = sc.getContext('2d').getImageData(0, 0, sc.width, sc.height).data;
  let bx0 = sc.width, by0 = sc.height, bx1 = -1, by1 = -1;
  for (let y = 0; y < sc.height; y++) {
    for (let x = 0; x < sc.width; x++) {
      if (!sd[(y * sc.width + x) * 4 + 3]) continue;
      bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
    }
  }
  const grab = (d) => {
    g.teleportTile(40, 24);
    g.pose(d, 1);
    g.renderNow();
    const cv = document.getElementById('game');
    const ctx = cv.getContext('2d');
    const zoom = g.zoom, dpr = cv.width / window.innerWidth;
    const sx = Math.round((g.G.player.x - g.charSize.w / 2 - g.cam.x) * zoom * dpr + bx0 * zoom * dpr);
    const sy = Math.round((g.G.player.y - g.charSize.h - g.cam.y) * zoom * dpr + by0 * zoom * dpr);
    const w = Math.round((bx1 - bx0 + 1) * zoom * dpr), h = Math.round((by1 - by0 + 1) * zoom * dpr);
    return { w, h, data: ctx.getImageData(sx, sy, w, h).data };
  };
  const L = grab('left'), R = grab('right');
  if (L.w !== R.w || L.h !== R.h) return 100;
  // 카메라 반올림으로 1~2px 어긋날 수 있어 최소값을 씁니다
  const cmp = (flip) => {
    let best = 100;
    for (let ox = -3; ox <= 3; ox++) {
      for (let oy = -2; oy <= 2; oy++) {
        let diff = 0, total = 0;
        for (let y = 0; y < L.h; y++) {
          for (let x = 0; x < L.w; x++) {
            const rx = (flip ? R.w - 1 - x : x) + ox, ry = y + oy;
            if (rx < 0 || ry < 0 || rx >= R.w || ry >= R.h) continue;
            const a = (y * L.w + x) * 4;
            const b = (ry * R.w + rx) * 4;
            total++;
            if (Math.abs(L.data[a] - R.data[b]) > 24
              || Math.abs(L.data[a + 1] - R.data[b + 1]) > 24
              || Math.abs(L.data[a + 2] - R.data[b + 2]) > 24) diff++;
          }
        }
        best = Math.min(best, Math.round((diff / Math.max(1, total)) * 100));
      }
    }
    return best;
  };
  return { mirror: cmp(true), plain: cmp(false) };
});
check('화면의 왼쪽·오른쪽 보행이 정확한 거울상 (역방향 버그 없음)', mirrorDiff.plain > 20 && mirrorDiff.mirror <= mirrorDiff.plain * 0.7, `거울상 ${mirrorDiff.mirror}% · 같은 방향 ${mirrorDiff.plain}%`);

// (d) 4프레임 연속 컷 — 두 방향
for (const dir of ['left', 'right']) {
  for (let f = 0; f < 4; f++) {
    await p1.evaluate(([d, frame]) => window.__game.pose(d, frame), [dir, f]);
    await p1.waitForTimeout(110);
    await shot(p1, `walk-${dir}-${f}`);
  }
}
await p1.evaluate(() => window.__game.unpose());

// (e) 실제로 걸을 때 프레임이 흐르는지 (예전엔 사실상 멈춰 있었습니다)
await p1.evaluate(() => { window.__game.teleportTile(40, 24); window.__game.face('right'); });
await p1.keyboard.down('ArrowRight');
await p1.waitForTimeout(120);
const animA = await p1.evaluate(() => window.__game.G.player.anim);
await p1.waitForTimeout(500);
const animB = await p1.evaluate(() => window.__game.G.player.anim);
await p1.keyboard.up('ArrowRight');
check('걷는 동안 보행 프레임이 흐름', animB - animA > 0.9, `${animA.toFixed(2)} → ${animB.toFixed(2)}`);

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

// ── 9. 모바일 가로 모드 (844×390) ─────────────────
const cm = await browser.newContext({
  viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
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
    pad: !document.getElementById('mobile-pad').hidden,
    slots: document.querySelectorAll('#hotbar .slot').length,
    slot: box('#hotbar .slot'),
    hotbar: box('#hotbar'),
    joy: box('#joystick'),
    act: box('#action-btn'),
    chat: box('#chat-toggle'),
    chip: box('#tool-chip'),
    top: box('.topbar'),
    stam: box('.stamina-wrap'),
    coins: box('.coins'),
    rotate: !document.getElementById('rotate-hint').hidden,
    chipText: document.getElementById('tool-chip').textContent,
    toolNameShown: getComputedStyle(document.querySelector('#hotbar .slot em')).display !== 'none',
  };
});
check('가로 모드: 세로 안내 숨김', !layout.rotate);
check('가로 모드: 조이스틱 왼쪽 아래', !!layout.joy && layout.joy.x < 140 && layout.joy.y > layout.vh * 0.55,
  layout.joy ? `x ${layout.joy.x} · y ${layout.joy.y} · ${layout.joy.w}px` : 'none');
check('가로 모드: A 버튼 오른쪽 아래', !!layout.act && layout.act.x > layout.vw - 160 && layout.act.w >= 70,
  layout.act ? `x ${layout.act.x} · ${layout.act.w}px` : 'none');
check('가로 모드: 채팅 토글 오른쪽 아래', !!layout.chat && layout.chat.x > layout.vw - 160,
  layout.chat ? `x ${layout.chat.x}` : 'none');
check('가로 모드: 핫바 7칸 · 슬롯 44px 이상', layout.slots === 7 && layout.slot.w >= 44 && layout.slot.h >= 44,
  `${layout.slots}칸 · ${layout.slot.w}×${layout.slot.h}`);
check('가로 모드: 핫바가 화면 가운데 아래', Math.abs((layout.hotbar.x + layout.hotbar.w / 2) - layout.vw / 2) < 12,
  `중심 ${Math.round(layout.hotbar.x + layout.hotbar.w / 2)} / ${layout.vw}`);
check('가로 모드: 상단 한 줄 (시계·기력·자금)', layout.top.h <= 46 && layout.stam.y < 46 && layout.coins.y < 46,
  `top ${layout.top.h}px · 기력 y ${layout.stam.y}`);
check('선택한 도구가 이름으로 보임', layout.toolNameShown && layout.chipText === '괭이', layout.chipText);
check('도구 칩이 핫바 위에 표시', !!layout.chip && layout.chip.y + layout.chip.h <= layout.hotbar.y + 2,
  layout.chip ? `chip y ${layout.chip.y} / hotbar y ${layout.hotbar.y}` : 'none');

// 핫바를 손가락으로 눌러 즉시 바뀌는지
const slotBox = await pm.locator('#hotbar .slot[data-tool="pickaxe"]').boundingBox();
await pm.touchscreen.tap(slotBox.x + slotBox.width / 2, slotBox.y + slotBox.height / 2);
await pm.waitForTimeout(120);
const pick = await pm.evaluate(() => ({
  tool: window.__game.G.tool,
  on: document.querySelector('#hotbar .slot[data-tool="pickaxe"]').classList.contains('on'),
  chip: document.getElementById('tool-chip').textContent,
  gold: getComputedStyle(document.querySelector('#hotbar .slot.on')).boxShadow,
}));
check('핫바 터치로 도구 전환', pick.tool === 'pickaxe' && pick.on && pick.chip === '곡괭이', JSON.stringify({ tool: pick.tool, chip: pick.chip }));
check('선택 슬롯 금색 테두리', /232, 194, 74|rgb\(232, 194, 74\)/.test(pick.gold), pick.gold.slice(0, 42));
await shot(pm, '08-mobile-landscape-hotbar');

// A 버튼으로 밭 갈기
await pm.evaluate(() => { window.__game.setTool('hoe'); window.__game.teleportTile(22, 24); window.__game.face('down'); });
await pm.waitForTimeout(150);
const plotsBefore = await pm.evaluate(() => window.__game.state.plots.length);
const ab = await pm.locator('#action-btn').boundingBox();
await pm.touchscreen.tap(ab.x + ab.width / 2, ab.y + ab.height / 2);
await pm.waitForTimeout(700);
const plotsAfter = await pm.evaluate(() => window.__game.state.plots.length);
check('A 버튼으로 도구 사용', plotsAfter > plotsBefore, `${plotsBefore} → ${plotsAfter}`);

// 조이스틱으로 왼쪽/오른쪽 걷기 + 방향 확인
async function joyWalk(dirX) {
  const before = await pm.evaluate(() => ({ x: window.__game.G.player.x, dir: window.__game.G.player.dir }));
  const jb = await pm.locator('#joystick').boundingBox();
  const cx = jb.x + jb.width / 2, cy = jb.y + jb.height / 2;
  await pm.touchscreen.tap(cx, cy); // 포커스
  await pm.mouse.move(cx, cy);
  await pm.mouse.down();
  await pm.mouse.move(cx + dirX, cy, { steps: 4 });
  await pm.waitForTimeout(650);
  const during = await pm.evaluate(() => ({ x: window.__game.G.player.x, dir: window.__game.G.player.dir, moving: window.__game.G.player.moving }));
  await pm.mouse.up();
  await pm.waitForTimeout(150);
  return { before, during };
}
const joyRight = await joyWalk(46);
check('가로 모드: 조이스틱 오른쪽 → 오른쪽을 보며 이동',
  joyRight.during.x > joyRight.before.x + 8 && joyRight.during.dir === 'right',
  `x ${joyRight.before.x.toFixed(0)} → ${joyRight.during.x.toFixed(0)} · ${joyRight.during.dir}`);
await shot(pm, '09-mobile-landscape-walk-right');
const joyLeft = await joyWalk(-46);
check('가로 모드: 조이스틱 왼쪽 → 왼쪽을 보며 이동',
  joyLeft.during.x < joyLeft.before.x - 8 && joyLeft.during.dir === 'left',
  `x ${joyLeft.before.x.toFixed(0)} → ${joyLeft.during.x.toFixed(0)} · ${joyLeft.during.dir}`);
await shot(pm, '10-mobile-landscape-walk-left');

// 채팅 토글이 열리는지
await pm.evaluate(() => { document.getElementById('chat-toggle').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
await pm.waitForTimeout(200);
const chatOpen = await pm.evaluate(() => !document.getElementById('chatbar').hidden);
check('가로 모드: 채팅 토글 열림', chatOpen);
await shot(pm, '11-mobile-landscape-chat');
await pm.evaluate(() => { document.getElementById('chat-close').click(); });

// ── 9-1. 세로로 열면 회전 안내 ────────────────────
const cp = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
});
const pp = await cp.newPage();
watch(pp, 'portrait');
await pp.goto(BASE, { waitUntil: 'networkidle' });
await pp.waitForTimeout(600);
const hint = await pp.evaluate(() => ({
  shown: !document.getElementById('rotate-hint').hidden,
  text: document.querySelector('.rotate-box h2').textContent,
  button: document.getElementById('rotate-continue').textContent,
}));
check('세로 화면이면 가로로 돌리라는 안내', hint.shown && /가로/.test(hint.text), hint.text);
await shot(pp, '12-portrait-rotate-hint');
await pp.click('#rotate-continue');
await pp.waitForTimeout(250);
check('"세로로 계속"으로 넘어갈 수 있음', await pp.evaluate(() => document.getElementById('rotate-hint').hidden), hint.button);
await pp.setViewportSize({ width: 844, height: 390 });
await pp.waitForTimeout(400);
const afterRotate = await pp.evaluate(() => ({
  hint: !document.getElementById('rotate-hint').hidden,
  landscape: window.innerWidth > window.innerHeight,
  intro: !document.getElementById('intro').hidden,
}));
check('가로로 돌리면 안내가 사라짐', !afterRotate.hint && afterRotate.landscape && afterRotate.intro);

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
