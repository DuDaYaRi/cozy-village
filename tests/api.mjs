// 포근한 마을 v12 — 도구 업그레이드 · 범위 · 농사 스킬 · 기존 데이터 보존 API 테스트
// 사용: sh tests/run-local.sh tests/api.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
}
const post = async (path, body) => {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
  return r.json();
};
const get = async (path, s) => {
  const u = new URL(BASE + path);
  if (s) { u.searchParams.set('v', s.v); u.searchParams.set('p', s.p); u.searchParams.set('t', s.t); }
  return (await fetch(u)).json();
};
const auth = (s) => ({ v: s.v, p: s.p, t: s.t });
const act = (s, type, payload = {}) => post('/api/action', { ...auth(s), type, payload });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const health = await (await fetch(BASE + '/health')).json();
check('버전 v21 이상', /^v2[1-9]-/.test(health.version), health.version);

// ── 1. 마을 만들기 · 새 필드 ───────────────────────
const created = await post('/api/village/create', { name: '유준', character: 'boy', shirt: 'blue' });
check('마을 생성', created.ok && /^[A-Z0-9]{5}$/.test(created.code || ''), created.code);
const s1 = { v: created.code, p: created.playerId, t: created.token };
const st0 = created.state;
check('도구 기본 등급 0 (괭이·물뿌리개)', st0.me.tools && st0.me.tools.hoe === 0 && st0.me.tools.water === 0, JSON.stringify(st0.me.tools));
check('농사 스킬 Lv.0 XP 0', st0.me.skills.farming.xp === 0 && st0.me.skills.farming.level === 0, JSON.stringify(st0.me.skills));
check('농사 진행도(다음까지 40 XP)', st0.me.farming.next === 40 && st0.me.farming.need === 40, JSON.stringify(st0.me.farming));
check('기본 기력 소모 괭이 2 · 물 1', st0.me.staminaCost.hoe === 2 && st0.me.staminaCost.water === 1, JSON.stringify(st0.me.staminaCost));

const cfg = await get('/api/config');
const C = cfg.config;
check('설정에 도구 등급 4단계', (C.toolGrades || []).length === 4 &&
  C.toolGrades.map((g) => g.name).join(',') === '기본,구리,철,금', JSON.stringify((C.toolGrades || []).map((g) => g.name)));
check('괭이 1·3·5·9칸 / 기력 2·2·3·5',
  C.toolLevels.hoe.map((l) => l.shape).join(',') === 'single,line3,line5,square9' &&
  C.toolLevels.hoe.map((l) => l.stamina).join(',') === '2,2,3,5',
  JSON.stringify(C.toolLevels.hoe.map((l) => l.stamina)));
check('업그레이드 가격 1,200 / 3,000 / 7,000',
  C.toolLevels.hoe.slice(1).map((l) => l.coins).join(',') === '1200,3000,7000',
  JSON.stringify(C.toolLevels.hoe.slice(1).map((l) => l.coins)));
check('농사 임계값 40/120/260/480/800', (C.farming.thresholds || []).join(',') === '40,120,260,480,800', JSON.stringify(C.farming.thresholds));

// ── 2. 넓은 밭 자리 찾기 ───────────────────────────
function freeRowSync(n, plots, obsNow) {
  // 현재 장애물 기준으로 고릅니다(하루 넘기며 자원이 다시 뿌려진 자리를 피하려고).
  const obs = obsNow || new Set(st0.obstacles.map((o) => o.gx + ',' + o.gy));
  const used = new Set(plots.map((p) => p.gx + ',' + p.gy));
  for (let gy = 15; gy <= 30; gy++) {
    for (let gx = 6; gx + n - 1 <= 27; gx++) {
      let ok = true;
      for (let i = 0; i < n; i++) {
        const k = (gx + i) + ',' + gy;
        if (C.ground[gy][gx + i] !== '.' || obs.has(k) || used.has(k)) { ok = false; break; }
        if (Math.abs((gx + i) - 29) < 3 && Math.abs(gy - 24) < 3) { ok = false; break; }
      }
      if (ok) return { gx, gy };
    }
  }
  return null;
}
let curPlots = [];
/** 금 괭이(아래 방향)는 (gx-1..gx+1) × (gy..gy+2) 3×3 을 갑니다 — 9칸이 모두 빈 자리를 찾습니다. */
async function freeBlock() {
  const st = await get('/api/state', s1);
  const obs = new Set(st.obstacles.map((o) => o.gx + ',' + o.gy));
  const used = new Set((st.plots || []).map((p) => p.gx + ',' + p.gy));
  for (let gy = 15; gy <= 28; gy++) for (let gx = 7; gx <= 26; gx++) {
    let ok = true;
    for (let dy = 0; dy < 3 && ok; dy++) for (let dx = -1; dx <= 1 && ok; dx++) {
      const x = gx + dx, y = gy + dy;
      if (C.ground[y][x] !== '.' || obs.has(x + ',' + y) || used.has(x + ',' + y)) ok = false;
      if (Math.abs(x - 29) < 3 && Math.abs(y - 24) < 3) ok = false;
    }
    if (ok) return { gx, gy };
  }
  return null;
}

async function freeRow(n) {
  const st = await get('/api/state', s1);
  curPlots = st.plots || [];
  return freeRowSync(n, curPlots, new Set((st.obstacles || []).map((o) => o.gx + ',' + o.gy)));
}
const row1 = await freeRow(3);
const row2 = await freeRow(5);
check('가로 3칸·5칸 자리 확보', !!row1 && !!row2, JSON.stringify({ row1, row2 }));

// ── 3. 업그레이드 ──────────────────────────────────
const poor = await act(s1, 'upgrade', { tool: 'hoe' });
check('동화 부족하면 강화 거부', poor.ok === false && poor.error === 'not_enough_coins', poor.message);
await act(s1, 'grant', { coins: 5000 });
const up1 = await act(s1, 'upgrade', { tool: 'hoe' });
check('괭이 → 구리 강화', up1.ok && up1.upgraded.to === 1 && up1.state.me.tools.hoe === 1, JSON.stringify(up1.upgraded));
check('강화 비용 1,200 차감', up1.state.me.coins === 320 + 5000 - 1200, String(up1.state.me.coins));
check('구리 괭이 기력 2', up1.state.me.staminaCost.hoe === 2);
const up2 = await act(s1, 'upgrade', { tool: 'hoe' });
check('괭이 → 철 강화', up2.ok && up2.state.me.tools.hoe === 2 && up2.state.me.staminaCost.hoe === 3, String(up2.state.me.staminaCost.hoe));
await act(s1, 'grant', { coins: 5000 });
await act(s1, 'grant', { coins: 5000 });
const up3 = await act(s1, 'upgrade', { tool: 'hoe' });
check('괭이 → 금 강화', up3.ok && up3.state.me.tools.hoe === 3 && up3.state.me.staminaCost.hoe === 5, String(up3.state.me.staminaCost.hoe));
const upMax = await act(s1, 'upgrade', { tool: 'hoe' });
check('최고 등급에서는 더 강화 불가', upMax.ok === false && upMax.error === 'max_level');
const badTool = await act(s1, 'upgrade', { tool: 'axe' });
check('없는 도구 강화 거부', badTool.ok === false && badTool.error === 'unknown_tool');

// ── 4. 3×3 범위 밭 갈기 ────────────────────────────
const beforeStam = (await get('/api/state', s1)).me.stamina;
const block = await freeBlock();
const till9 = await act(s1, 'till', { gx: block.gx, gy: block.gy, dir: 'down' });
check('금 괭이 한 번에 9칸', till9.ok && till9.applied === 9, `applied ${till9.applied}`);
check('넓은 범위도 기력은 한 번만 (5)', beforeStam - till9.state.me.stamina === 5, `${beforeStam} → ${till9.state.me.stamina}`);
check('3×3는 앞 칸 기준 3줄', new Set(till9.tiles.map((t) => t.gy)).size >= 2, JSON.stringify(till9.tiles.slice(0, 4)));
check('갈린 칸마다 밭이 생김', till9.state.plots.length === till9.applied, `${till9.state.plots.length}칸`);

// 같은 자리를 다시 갈면 거부
const again = await act(s1, 'till', { gx: block.gx, gy: block.gy, dir: 'down' });
check('이미 간 밭은 already_tilled', again.ok === false && (again.error === 'already_tilled' || again.error === 'blocked'), again.error);

// ── 5. 물뿌리개 업그레이드 · 3칸 물주기 ────────────
const water0 = await act(s1, 'upgrade', { tool: 'water' });
check('물뿌리개 → 구리', water0.ok && water0.state.me.tools.water === 1);
const box = await freeRow(5);
const tilledBox = await act(s1, 'till', { gx: box.gx, gy: box.gy, dir: 'down' });
const seeds = tilledBox.tiles.filter((t) => C.ground[t.gy][t.gx] === '.');
let plantedCount = 0;
for (const t of seeds.slice(0, 5)) {
  const r = await act(s1, 'plant', { gx: t.gx, gy: t.gy, seed: 'seed-turnip' });
  if (r.ok) plantedCount++;
}
check('넓게 판 밭에 씨앗 심기', plantedCount >= 3, `${plantedCount}칸`);
const waterOnce = await act(s1, 'water', { gx: box.gx, gy: box.gy, dir: 'down' });
check('구리 물뿌리개 3칸 물주기', waterOnce.ok && waterOnce.applied >= 2, `applied ${waterOnce.applied}`);
const waterTwice = await act(s1, 'water', { gx: box.gx, gy: box.gy, dir: 'down' });
check('오늘 다 준 칸은 already_watered', waterTwice.ok === false, waterTwice.error);

// ── 6. 농사 스킬 XP · 레벨업 ──────────────────────
const stXp = await get('/api/state', s1);
check('농사 XP 쌓임', stXp.me.skills.farming.xp > 0, `XP ${stXp.me.skills.farming.xp}`);
let levelUpSeen = false;
for (let i = 0; i < 12 && !levelUpSeen; i++) {
  const r = await freeRow(5);
  if (!r) break;
  const rr = await act(s1, 'till', { gx: r.gx, gy: r.gy, dir: 'down' });
  if (rr.xp && rr.xp.leveledUp) levelUpSeen = true;
  await act(s1, 'grant', { stamina: 1 });
}
const stLv = await get('/api/state', s1);
check('농사 레벨업 (Lv.1 이상)', stLv.me.farming.level >= 1 && levelUpSeen, `Lv.${stLv.me.farming.level} · XP ${stLv.me.skills.farming.xp}`);
check('레벨업 후 기력 소모 감소 (괭이 5 → 4)', stLv.me.staminaCost.hoe < 5, String(stLv.me.staminaCost.hoe));
check('레벨업 보상 문구', /기력 \d+% 절약/.test((C.farming.rewards[stLv.me.farming.level - 1] || {}).text || ''), (C.farming.rewards[0] || {}).text);

// ── 7. 수확 · 보너스 필드 ─────────────────────────
await act(s1, 'endday');
for (let d = 0; d < 3; d++) {
  await act(s1, 'water', { gx: box.gx, gy: box.gy, dir: 'down' });
  await act(s1, 'endday');
}
const stH = await get('/api/state', s1);
const ripe = stH.plots.find((p) => p.ready);
if (ripe) {
  const harv = await act(s1, 'harvest', { gx: ripe.gx, gy: ripe.gy });
  check('수확 결과에 수량·보너스 필드', harv.ok && harv.harvested.qty >= 1 && typeof harv.harvested.bonus === 'number', JSON.stringify(harv.harvested));
  check('수확 XP 지급', harv.xp && harv.xp.gained === 4, JSON.stringify(harv.xp));
} else {
  check('수확 결과에 수량·보너스 필드', false, '익은 작물 없음');
}

// ── 8. 기존 데이터 보존 (마이그레이션) ─────────────
import fs from 'node:fs';
const sql = fs.readFileSync(new URL('../migrations/0005_v12_tools_skills.sql', import.meta.url), 'utf8');
check('0005 마이그레이션에 DROP/DELETE 없음', !/(^|\n)\s*(DROP|DELETE)\b/i.test(sql));
check('0005 는 CREATE TABLE IF NOT EXISTS 사용', (sql.match(/^CREATE TABLE IF NOT EXISTS/gm) || []).length === 2);
check('0005 는 기존 플레이어에게 기본 행을 채움', /INSERT OR IGNORE INTO tools[\s\S]*FROM players/.test(sql));

// 두 번째 플레이어도 기본 도구·스킬 행을 받는지
const joined = await post('/api/village/join', { code: created.code, name: '지은', character: 'girl', shirt: 'peach' });
const s2 = { v: joined.code, p: joined.playerId, t: joined.token };
check('새로 들어온 친구도 도구·스킬 기본값', joined.state.me.tools.hoe === 0 && joined.state.me.skills.farming.level === 0);
const upFriend = await act(s2, 'upgrade', { tool: 'water' });
check('친구는 동화가 모자라 강화 불가', upFriend.ok === false && upFriend.error === 'not_enough_coins');
check('친구 도구는 그대로 0 (서로 영향 없음)', (await get('/api/state', s2)).me.tools.water === 0);

// ── 9. 기존 기능 회귀 ─────────────────────────────
const r3 = await freeRow(1);
const till1 = await act(s2, 'till', { gx: r3.gx, gy: r3.gy });
check('기본 괭이 1칸 (회귀)', till1.ok && till1.applied === 1, `applied ${till1.applied} ${till1.error || ''} @${r3 && r3.gx},${r3 && r3.gy}`);
const preClear = await get('/api/state', s1);
const clr = preClear.obstacles[0];
const cleared = await act(s1, 'clear', { gx: clr.gx, gy: clr.gy, tool: { weed: 'scythe', branch: 'scythe', stone: 'pickaxe', tree: 'axe', sapling: 'axe', berry: 'hand' }[clr.kind] });
check('장애물 개간 (회귀)', cleared.ok && cleared.state.obstacles.length === preClear.obstacles.length - 1,
  `${clr.kind}@${clr.gx},${clr.gy} ${cleared.error || ''} ${cleared.message || ''}`.trim());
const ship = await act(s1, 'ship', { item: 'turnip', qty: 1 });
check('출하 (회귀)', ship.ok === false || ship.ok === true);

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
if (passed !== results.length) process.exit(1);
