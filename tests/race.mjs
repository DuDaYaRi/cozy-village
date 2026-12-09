// 포근한 마을 — 동시 요청(경합) 테스트
// 두 사람이 같은 순간에 누르거나 요청을 연달아 보내도 아이템이 복사되거나
// 동화·재고·기력이 음수가 되지 않는지 확인합니다.
// 사용: sh tests/run-local.sh tests/race.mjs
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
const state = async (s) => {
  const u = new URL(BASE + '/api/state');
  for (const k of ['v', 'p', 't']) u.searchParams.set(k, s[k]);
  return (await fetch(u)).json();
};
const act = (s, type, payload = {}) => post('/api/action', { v: s.v, p: s.p, t: s.t, type, payload });
const many = (n, fn) => Promise.all(Array.from({ length: n }, (_, i) => fn(i)));
const okCount = (rs) => rs.filter((r) => r.ok).length;
const inv = (st, item) => st.inventory[item] || 0;

const created = await post('/api/village/create', { name: '유준', character: 'boy' });
const s1 = { v: created.code, p: created.playerId, t: created.token };
const joined = await post('/api/village/join', { code: created.code, name: '100%', character: 'girl' });
const s2 = { v: joined.code, p: joined.playerId, t: joined.token };
check('두 사람 입장', created.ok && joined.ok);

const cfg = (await (await fetch(BASE + '/api/config')).json()).config;
const obstacles = created.state.obstacles;
const obsSet = new Set(obstacles.map((o) => o.gx + ',' + o.gy));
const used = new Set();
function freeTile() {
  for (let gy = 15; gy <= 30; gy++) for (let gx = 6; gx <= 27; gx++) {
    const k = gx + ',' + gy;
    if (cfg.ground[gy][gx] !== '.' || obsSet.has(k) || used.has(k)) continue;
    if (Math.abs(gx - 29) < 3 && Math.abs(gy - 24) < 3) continue;
    used.add(k);
    return { gx, gy };
  }
  throw new Error('빈 칸 없음');
}

// ── 1. 같은 작물 동시 수확 ─────────────────────────
{
  const t = freeTile();
  await act(s1, 'till', { ...t, dir: 'down' });
  await act(s1, 'plant', { ...t, seed: 'seed-turnip' });
  await act(s1, 'growall');
  const [b1, b2] = [inv(await state(s1), 'turnip'), inv(await state(s2), 'turnip')];
  const rs = await many(10, (i) => act(i % 2 ? s2 : s1, 'harvest', t));
  const [a1, a2] = [inv(await state(s1), 'turnip'), inv(await state(s2), 'turnip')];
  check('동시 수확 10회 → 한 번만 성공', okCount(rs) === 1, `성공 ${okCount(rs)}`);
  check('동시 수확 → 순무는 딱 1개만 생김', (a1 - b1) + (a2 - b2) === 1, `+${(a1 - b1) + (a2 - b2)}`);
}

// ── 2. 동화 부족한데 구매 연타 ────────────────────
{
  const st = await state(s1);
  const price = cfg.items.bread.price;
  const canBuy = Math.floor(st.me.coins / price);
  const rs = await many(canBuy + 8, () => act(s1, 'buy', { item: 'bread', qty: 1 }));
  const after = await state(s1);
  check('구매 연타 → 살 수 있는 만큼만 성공', okCount(rs) === canBuy, `성공 ${okCount(rs)} / 가능 ${canBuy}`);
  check('구매 연타 → 동화가 음수가 되지 않음', after.me.coins >= 0 && after.me.coins === st.me.coins - canBuy * price, `${after.me.coins}`);
  check('구매 연타 → 빵은 낸 만큼만', inv(after, 'bread') === inv(st, 'bread') + canBuy, `${inv(after, 'bread')}`);
}

// ── 3. 도구 강화 연타 ─────────────────────────────
{
  await act(s1, 'grant', { coins: 1500 });
  const st = await state(s1);
  const rs = await many(6, () => act(s1, 'upgrade', { tool: 'hoe' }));
  const after = await state(s1);
  const spent = st.me.coins - after.me.coins;
  const lv = after.me.tools.hoe;
  check('강화 연타 → 오른 등급만큼만 동화 차감', spent === [0, 1200, 4200, 11200][lv] - [0, 1200, 4200, 11200][st.me.tools.hoe],
    `등급 ${st.me.tools.hoe}→${lv}, 차감 ${spent}`);
  check('강화 연타 → 동화로 갈 수 있는 등급까지만 (구리)', lv === 1 && okCount(rs) === 1, `등급 ${lv}, 성공 ${okCount(rs)}`);
  check('강화 연타 → 동화가 음수가 되지 않음', after.me.coins >= 0, `${after.me.coins}`);
}

// ── 4. 가진 것보다 많이 출하 ──────────────────────
{
  const st = await state(s2);
  const have = inv(st, 'wood');
  const rs = await many(have + 6, () => act(s2, 'ship', { item: 'wood', qty: 1 }));
  const after = await state(s2);
  check('출하 연타 → 가진 개수만큼만 성공', okCount(rs) === have, `성공 ${okCount(rs)} / 보유 ${have}`);
  check('출하 연타 → 재고 0, 음수 아님', inv(after, 'wood') === 0 && !(after.inventory.wood < 0));
  check('출하 연타 → 출하 상자에 보유 개수만큼', after.shipments.filter((x) => x.item === 'wood').reduce((n, x) => n + x.qty, 0) === have);
}

// ── 5. 같은 장애물 동시 개간 ──────────────────────
{
  const ob = obstacles.find((o) => o.kind === 'stone');
  const wrong = await act(s1, 'clear', { gx: ob.gx, gy: ob.gy, tool: 'axe' });
  check('잘못된 도구로는 개간 불가', wrong.ok === false && wrong.error === 'wrong_tool', wrong.error);
  const [b1, b2] = [inv(await state(s1), 'stone'), inv(await state(s2), 'stone')];
  const rs = await many(8, (i) => act(i % 2 ? s2 : s1, 'clear', { gx: ob.gx, gy: ob.gy, tool: 'pickaxe' }));
  const [a1, a2] = [inv(await state(s1), 'stone'), inv(await state(s2), 'stone')];
  check('동시 개간 8회 → 한 번만 성공', okCount(rs) === 1, `성공 ${okCount(rs)}`);
  check('동시 개간 → 돌멩이는 1개만', (a1 - b1) + (a2 - b2) === 1, `+${(a1 - b1) + (a2 - b2)}`);
}

// ── 6. 기력 부족한데 밭 갈기 연타 ─────────────────
{
  await act(s2, 'grant', { setStamina: 5 });
  const cost = (await state(s2)).me.staminaCost.hoe;
  const tiles = Array.from({ length: 8 }, () => freeTile());
  const rs = await many(tiles.length, (i) => act(s2, 'till', { ...tiles[i], dir: 'down' }));
  const after = await state(s2);
  const expect = Math.floor(5 / cost);
  check('기력 연타 → 기력이 닿는 만큼만 성공', okCount(rs) === expect, `성공 ${okCount(rs)} / 가능 ${expect}`);
  check('기력 연타 → 기력이 음수가 되지 않음', after.me.stamina === 5 - expect * cost, `${after.me.stamina}`);
  const tilled = tiles.filter((t) => after.plots.some((p) => p.gx === t.gx && p.gy === t.gy)).length;
  check('기력 연타 → 실패한 칸은 갈리지 않음', tilled === expect, `갈린 칸 ${tilled}`);
}

// ── 7. 하루 넘기기 동시 호출 ──────────────────────
{
  const st = await state(s2);
  const shipTotal = st.shipmentTotal;
  // 실제 경로(잠자기·26시 마감)처럼 '넘길 날짜'를 함께 보냅니다.
  const rs = await many(5, (i) => act(i % 2 ? s2 : s1, 'endday', { day: st.day }));
  const after = await state(s2);
  check('하루 넘기기 5회 동시 → 날짜는 하루만', after.day === st.day + 1, `${st.day}→${after.day}`);
  check('하루 넘기기 동시 → 출하 정산은 한 번만', after.me.coins === st.me.coins + shipTotal, `${st.me.coins}+${shipTotal}→${after.me.coins}`);
  check('하루 넘기기 동시 → 아침 정산 보고서', after.report && after.report.total === shipTotal, JSON.stringify(after.report));
  check('하루 넘기기 동시 → 성공 응답은 하나', okCount(rs) === 1, `성공 ${okCount(rs)}`);
}

// ── 8. 웹소켓 신원은 DB 값 (이름 위조 · % 이름) ──
if (typeof WebSocket === 'function') {
  const wsUrl = (s, extra) => BASE.replace(/^http/, 'ws') + '/ws?' + new URLSearchParams({ v: s.v, p: s.p, t: s.t, ...extra });
  const open = (url) => new Promise((res, rej) => {
    const w = new WebSocket(url);
    const msgs = [];
    w.onmessage = (e) => msgs.push(JSON.parse(e.data));
    w.onopen = () => res({ w, msgs });
    w.onerror = () => rej(new Error('ws'));
  });
  const a = await open(wsUrl(s1, { n: '유준' }));
  const b = await open(wsUrl(s2, { n: '가짜이름', s: '0' }));
  await new Promise((r) => setTimeout(r, 600));
  const join = a.msgs.find((m) => m.t === 'join');
  check('웹소켓: 위조한 이름 대신 DB 이름이 전달됨', join && join.player.name === '100%', join && join.player.name);
  check('웹소켓: 위조한 슬롯 대신 DB 슬롯', join && join.player.slot === 1, join && String(join.player.slot));
  check('웹소켓: % 가 든 이름도 접속 성공', !!b.msgs.find((m) => m.t === 'welcome'));
  a.w.close(); b.w.close();
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
if (passed !== results.length) process.exit(1);
