// 포근한 마을 v6 — API/D1 로직 테스트
// 사용: sh tests/run-local.sh tests/v6-api.mjs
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

// ── 1. 마을 만들기 ─────────────────────────────
const created = await post('/api/village/create', { name: '유준', character: 'boy', shirt: 'blue' });
check('마을 생성', created.ok && /^[A-Z0-9]{5}$/.test(created.code || ''), created.code);
const s1 = { v: created.code, p: created.playerId, t: created.token };
const st0 = created.state;
check('시작 동화 320', st0.me.coins === 320, String(st0.me.coins));
check('시작 기력 100', st0.me.stamina === 100);
check('시작 씨앗·빵 지급', (st0.inventory['seed-turnip'] || 0) === 5 && (st0.inventory.bread || 0) === 1, JSON.stringify(st0.inventory));
check('공용 농장 장애물 배치', st0.obstacles.length >= 40, `${st0.obstacles.length}개`);
check('1일차 시작', st0.day === 1);

const cfg = await get('/api/config');
check('지도 64×46', cfg.config.mapW === 64 && cfg.config.mapH === 46, `${cfg.config.mapW}x${cfg.config.mapH}`);
check('주민 3명 일과', Object.keys(cfg.config.villagers).length === 3 &&
  Object.values(cfg.config.villagers).every((v) => v.schedule.length >= 5));
check('작물 4종', Object.keys(cfg.config.crops).length === 4);
check('집 2채', cfg.config.houses.length === 2 && cfg.config.houses[0].slot === 0);

// ── 2. 장애물 치우기 ───────────────────────────
const obst = st0.obstacles[0];
const cleared = await act(s1, 'clear', { gx: obst.gx, gy: obst.gy });
check('장애물 치우기', cleared.ok && cleared.state.obstacles.length === st0.obstacles.length - 1,
  `${obst.kind} → ${JSON.stringify(cleared.cleared)}`);
check('치운 자원 인벤토리 반영', (cleared.state.inventory[cleared.cleared.item] || 0) >= cleared.cleared.qty);

// ── 3. 밭 갈기 · 심기 · 물주기 ─────────────────
const free = [];
for (let gy = 14; gy < 32 && free.length < 6; gy++) {
  for (let gx = 4; gx < 30 && free.length < 6; gx++) {
    if (cfg.config.ground[gy][gx] !== '.') continue;
    if (cleared.state.obstacles.some((o) => o.gx === gx && o.gy === gy)) continue;
    if (Math.abs(gx - 29) < 4 && Math.abs(gy - 24) < 4) continue;
    free.push({ gx, gy });
  }
}
check('빈 농장 칸 확보', free.length === 6, JSON.stringify(free[0]));

const staminaBefore = cleared.state.me.stamina;
const tilled = await act(s1, 'till', free[0]);
check('괭이로 밭 갈기', tilled.ok && tilled.state.plots.some((p) => p.gx === free[0].gx && p.gy === free[0].gy));
check('밭 갈기 기력 -2', tilled.state.me.stamina === staminaBefore - 2, `${staminaBefore} → ${tilled.state.me.stamina}`);

const planted = await act(s1, 'plant', { gx: free[0].gx, gy: free[0].gy, seed: 'seed-turnip' });
const plot1 = planted.state?.plots?.find((p) => p.gx === free[0].gx && p.gy === free[0].gy);
check('순무 심기', planted.ok && plot1?.item === 'turnip' && plot1.growth === 0);
check('심은 만큼 씨앗 감소', planted.state.inventory['seed-turnip'] === 4);

const watered = await act(s1, 'water', { gx: free[0].gx, gy: free[0].gy });
check('물 주기', watered.ok && watered.state.plots.find((p) => p.gx === free[0].gx && p.gy === free[0].gy).watered);
const waterAgain = await act(s1, 'water', { gx: free[0].gx, gy: free[0].gy });
check('같은 날 두 번 물주기는 거부', waterAgain.ok === false && waterAgain.error === 'already_watered');

const notReady = await act(s1, 'harvest', { gx: free[0].gx, gy: free[0].gy });
check('덜 자란 작물 수확 거부', notReady.ok === false && notReady.error === 'not_ready', notReady.message);

// ── 4. 날 넘기기 · 성장 ───────────────────────
await act(s1, 'endday');
let after = await get('/api/state', s1);
const grown = after.plots.find((p) => p.gx === free[0].gx && p.gy === free[0].gy);
check('물 준 작물이 하루 성장', after.day === 2 && grown.growth === 1, `growth ${grown.growth}`);
check('날이 바뀌면 물 상태 초기화', grown.watered === false);
check('잠자고 나면 기력 회복', after.me.stamina === 100, String(after.me.stamina));

// 물 주고 3일 더 → 성숙
for (let i = 0; i < 2; i++) {
  await act(s1, 'water', { gx: free[0].gx, gy: free[0].gy });
  await act(s1, 'endday');
}
after = await get('/api/state', s1);
const ready = after.plots.find((p) => p.gx === free[0].gx && p.gy === free[0].gy);
check('순무 3일 만에 성숙', ready.ready === true, `growth ${ready.growth}/${ready.growDays}`);
const harvest = await act(s1, 'harvest', { gx: free[0].gx, gy: free[0].gy });
check('손으로 수확', harvest.ok && harvest.harvested.item === 'turnip' && harvest.state.inventory.turnip === 1);

// ── 5. 출하 · 정산 ────────────────────────────
const before = harvest.state.me.coins;
const shipped = await act(s1, 'ship', { item: 'turnip', qty: 1 });
check('출하 상자에 넣기', shipped.ok && !shipped.state.inventory.turnip && shipped.state.shipmentTotal === 42, JSON.stringify(shipped.state.shipments));
const end = await act(s1, 'endday');
check('다음 날 출하 정산', end.ok && end.state.me.coins === before + 42, `${before} → ${end.state.me.coins}`);
check('정산 리포트 저장', end.state.report && end.state.report.total === 42 && end.state.report.items[0].item === 'turnip',
  JSON.stringify(end.state.report));
check('출하 목록 비워짐', end.state.shipments.length === 0);

// ── 6. 상점 · 음식 ────────────────────────────
const coinsBefore = end.state.me.coins;
const potatoPrice = cfg.config.items['seed-potato'].price;
const bought = await act(s1, 'buy', { item: 'seed-potato', qty: 2 });
check('상점에서 씨앗 구매', bought.ok && bought.state.me.coins === coinsBefore - potatoPrice * 2, `${coinsBefore} → ${bought.state.me.coins}`);
const eaten = await act(s1, 'eat', { item: 'bread' });
check('빵으로 기력 회복', eaten.ok && eaten.state.me.stamina === 100);

// ── 7. 2인 협동 ───────────────────────────────
const joined = await post('/api/village/join', { code: created.code, name: '친구', character: 'girl', shirt: 'peach' });
check('친구 입장', joined.ok && joined.state.players.length === 2, `${joined.code}`);
const s2 = { v: joined.code, p: joined.playerId, t: joined.token };
check('친구는 다른 집', joined.state.players.find((p) => p.id === s2.p).slot === 1);
check('같은 농장 밭 공유', joined.state.plots.some((p) => p.gx === free[0].gx && p.gy === free[0].gy));
const full = await post('/api/village/join', { code: created.code, name: '세번째' });
check('세 번째 입장 거부', full.ok === false && full.error === 'village_full');

// 친구도 같은 밭에 물 주기 (공용 농장)
const p2 = free[1];
await act(s2, 'till', p2);
const p2plant = await act(s1, 'plant', { gx: p2.gx, gy: p2.gy, seed: 'seed-potato' });
check('한 명이 갈고 다른 한 명이 심기', p2plant.ok);
const p2water = await act(s2, 'water', { gx: p2.gx, gy: p2.gy });
check('친구가 남의 작물에 물 주기', p2water.ok);

// ── 8. 시계: 아무도 접속하지 않으면 멈춤 ────────
const c1 = await get('/api/clock', s1);
await sleep(1600);
const c2 = await get('/api/clock', s1);
check('접속자 없으면 시계 정지', c2.minute === c1.minute && c2.running === false,
  `${c1.minute} → ${c2.minute}, running ${c2.running}`);

// ── 9. 잘못된 요청 ────────────────────────────
const badTile = await act(s1, 'till', { gx: 0, gy: 0 });
check('농장 밖 밭 갈기 거부', badTile.ok === false && badTile.error === 'bad_tile');
const noSeed = await act(s2, 'plant', { gx: free[0].gx, gy: free[0].gy, seed: 'seed-corn' });
check('없는 씨앗 심기 거부', noSeed.ok === false);
const badAuth = await get('/api/state', { ...s1, t: 'nope' });
check('잘못된 토큰 거부', badAuth.ok === false);

// ── 결과 ─────────────────────────────────────
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
if (passed !== results.length) process.exit(1);
