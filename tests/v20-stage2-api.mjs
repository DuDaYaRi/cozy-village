// v20 2단계 API 검증 — 하루 자원 재생 · 상점 돌/나무(구매가>판매가) · 벤치/분수 휴식 · 묘목/산딸기 · 큰길 나무 정리
// 사용: sh tests/run-v17.sh tests/v20-stage2-api.mjs
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}

console.log('v20 2단계 API');
const cfg = (await (await fetch(BASE + '/api/config')).json()).config;

// ── 설정 ───────────────────────────────────────────────
check('상점에 돌·나무가 들어옴', cfg.shopStock.includes('stone') && cfg.shopStock.includes('wood'), cfg.shopStock.slice(-3).join(','));
check('구매가가 출하가보다 비쌈(사서 파는 이득 없음)',
  cfg.shopPrices.stone > cfg.items.stone.price && cfg.shopPrices.wood > cfg.items.wood.price,
  `stone ${cfg.shopPrices.stone}>${cfg.items.stone.price} · wood ${cfg.shopPrices.wood}>${cfg.items.wood.price}`);
check('산딸기는 먹으면 기력 12', cfg.items.berry && cfg.items.berry.stamina === 12);
check('묘목 기력 2', cfg.staminaCost.sapling === 2);
const roadTrees = cfg.maps.farm.objects.filter((o) => o.type === 'tree' && (o.y === 33 || o.y === 34));
check('농장 지도 장식 나무가 큰길에 없음', roadTrees.length === 0);
const vRoadTrees = cfg.maps.village.objects.filter((o) => o.type === 'tree' && (o.y === 33 || o.y === 34));
check('마을 지도 장식 나무도 큰길에 없음', vRoadTrees.length === 0);

// ── 입장 ───────────────────────────────────────────────
const c = await post('/api/village/create', { name: '검수', character: 'boy' });
check('마을 생성', c.ok, c.code);
const A = { v: c.code, p: c.playerId, t: c.token };
const act = (type, payload = {}) => post('/api/action', { ...A, type, payload });
let st = c.state;

const FIXED_TREES = [[21, 4], [27, 5], [32, 7], [33, 3], [33, 20], [33, 30], [4, 36], [18, 36], [25, 36], [30, 36], [10, 38], [14, 39], [21, 38], [28, 39]];
const farmTrees = st.obstacles.filter((o) => o.kind === 'tree');
// v22 — 지도가 넓어지면서 고정 나무 자리(FARM_TREES)가 늘었습니다. 개수는 그 목록을 기준으로 셉니다.
const { FARM_TREES } = await import('../src/world.js');
check('새 마을 고정 나무 + 무작위 10그루', farmTrees.length === FARM_TREES.length + 10, `trees=${farmTrees.length} (고정 ${FARM_TREES.length}+10)`);
check('새 마을 나무가 큰길(y 33·34)에 없음', farmTrees.every((o) => o.y !== 33 && o.y !== 34));
check('고정 나무가 모두 새 자리에 있음', FIXED_TREES.every(([gx, gy]) => farmTrees.some((o) => o.gx === gx && o.gy === gy)),
  FIXED_TREES.filter(([gx, gy]) => !farmTrees.some((o) => o.gx === gx && o.gy === gy)).map((t) => t.join(',')).join(' '));
const fixedSpaced = (() => {
  for (let i = 0; i < FIXED_TREES.length; i++) for (let j = i + 1; j < FIXED_TREES.length; j++) {
    if (Math.max(Math.abs(FIXED_TREES[i][0] - FIXED_TREES[j][0]), Math.abs(FIXED_TREES[i][1] - FIXED_TREES[j][1])) < 2) return false;
  }
  return true;
})();
check('고정 나무끼리 두 칸 이상 떨어짐', fixedSpaced);

const countKinds = (state) => state.obstacles.reduce((m, o) => (m[o.kind] = (m[o.kind] || 0) + 1, m), {});
const before = countKinds(st);
const totalBefore = st.obstacles.length;

// ── 하루 넘김 → 자원 재생 ─────────────────────────────
let r = await act('endday', { day: 1 });
check('하루 넘김 성공', r.ok && r.day === 2, `day=${r.day}`);
check('재생 수량 보고', r.respawned >= 15 && r.respawned <= 35, String(r.respawned));
st = r.state;
const afterKinds = countKinds(st);
check('장애물이 늘어남', st.obstacles.length > totalBefore, `${totalBefore} → ${st.obstacles.length}`);
check('돌이 다시 생김', (afterKinds.stone || 0) > (before.stone || 0), `${before.stone || 0} → ${afterKinds.stone || 0}`);
check('묘목이 생김', (afterKinds.sapling || 0) > 0, String(afterKinds.sapling || 0));
check('산딸기 덤불이 생김', (afterKinds.berry || 0) > 0, String(afterKinds.berry || 0));
check('재생된 자리는 밭 위가 아님', st.plots.every((pl) => !st.obstacles.some((o) => o.gx === pl.gx && o.gy === pl.gy)));
check('재생된 자리는 모두 농장 안 + 걸을 수 있는 땅', st.obstacles
  .filter((o) => ['sapling', 'berry'].includes(o.kind))
  .every((o) => o.gx >= cfg.farm.x1 && o.gx <= cfg.farm.x2 && o.gy >= cfg.farm.y1 && o.gy <= cfg.farm.y2
    && '. ,;'.includes(cfg.ground[o.gy][o.gx])));

// 같은 날을 다시 넘기면 아무것도 바뀌지 않아야 합니다(멱등)
const totalAfter = st.obstacles.length;
r = await act('endday', { day: 1 });
check('같은 날 두 번째 넘김은 거부', !r.ok, r.error || '');
st = await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json();
check('장애물이 두 배로 늘지 않음', st.obstacles.length === totalAfter, `${totalAfter} → ${st.obstacles.length}`);

// ── 묘목·산딸기 ─────────────────────────────────────────
const sapling = st.obstacles.find((o) => o.kind === 'sapling');
if (sapling) {
  await act('grant', { setStamina: 100 });
  r = await act('clear', { gx: sapling.gx, gy: sapling.gy, tool: 'scythe' });
  check('묘목은 낫으로 안 베임', !r.ok && r.error === 'wrong_tool', r.error || '');
  const woodBefore = r.state ? r.state.inventory.wood || 0 : 0;
  r = await act('clear', { gx: sapling.gx, gy: sapling.gy, tool: 'axe' });
  check('묘목을 도끼로 베면 나뭇가지 2', r.ok && r.cleared.qty === 2, JSON.stringify(r.cleared || {}));
  check('묘목 기력 2 소모', r.state.me.stamina === 98, String(r.state.me.stamina));
  check('가방에 나뭇가지가 늘어남', (r.state.inventory.wood || 0) >= woodBefore + 2);
  st = r.state;
}
const berry = st.obstacles.find((o) => o.kind === 'berry');
if (berry) {
  await act('grant', { setStamina: 100 });
  r = await act('clear', { gx: berry.gx, gy: berry.gy, tool: 'hand' });
  check('산딸기 덤불을 맨손으로 땀', r.ok && r.cleared.item === 'berry' && r.cleared.qty === 1, JSON.stringify(r.cleared || {}));
  check('산딸기 기력 1 소모', r.state.me.stamina === 99, String(r.state.me.stamina));
  check('산딸기가 가방에 들어옴', (r.state.inventory.berry || 0) >= 1);
  st = r.state;
}

// ── 상점: 돌 5개 사기 ───────────────────────────────────
await act('grant', { coins: 500 });
st = (await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json());
const coins0 = st.me.coins, stone0 = st.inventory.stone || 0;
r = await act('buy', { item: 'stone', qty: 5 });
check('돌 5개 구매 성공', r.ok);
check('구매가는 12 G × 5 = 60', r.state.me.coins === coins0 - 60, `${coins0} → ${r.state.me.coins}`);
check('가방 돌 +5', (r.state.inventory.stone || 0) === stone0 + 5, `${stone0} → ${r.state.inventory.stone}`);
st = r.state;
// 사서 출하하면 손해
r = await act('ship', { item: 'stone', qty: 5 });
check('돌 5개 출하는 30 G (60 G에 사서 손해)', r.ok && r.state.shipmentTotal >= 30, String(r.state.shipmentTotal));

// ── 휴식: 분수 ─────────────────────────────────────────
const fountain = cfg.maps.village.objects.find((o) => o.type === 'fountain');
const fx = fountain.x * 16 + 24, fy = fountain.y * 16 + 24;
await act('grant', { setStamina: 50 });
r = await act('rest', { x: fx, y: fy });
check('분수에서 쉬면 기력 +30', r.ok && r.state.me.stamina === 80, String(r.state.me.stamina));
r = await act('rest', { x: fx, y: fy });
check('같은 자리 두 번째는 거부', !r.ok && r.error === 'rested', r.error || '');
r = await act('rest', { x: 0, y: 0 });
check('멀리서는 쉴 수 없음', !r.ok && r.error === 'far', r.error || '');

const bench = cfg.maps.village.objects.find((o) => o.type === 'bench');
const bx = bench.x * 16 + 16, by = bench.y * 16 + 8;
await act('grant', { setStamina: 90 });
r = await act('rest', { x: bx, y: by });
check('벤치에서 쉬면 기력 +18, 최대 100 에서 멈춤', r.ok && r.state.me.stamina === 100, String(r.state.me.stamina));
await act('grant', { setStamina: 100 });
const bench2 = cfg.maps.village.objects.filter((o) => o.type === 'bench')[1];
r = await act('rest', { x: bench2.x * 16 + 16, y: bench2.y * 16 + 8 });
check('기력이 가득이면 쉬지 않음', !r.ok && r.error === 'full', r.error || '');
await act('grant', { setStamina: 50 });
r = await act('rest', { x: bench2.x * 16 + 16, y: bench2.y * 16 + 8 });
check('가득일 때 거부한 자리는 기록되지 않음', r.ok && r.state.me.stamina === 68, String(r.state.me.stamina));

// ── 3일 막힘 해소 계산 ────────────────────────────────
// 하루 더 넘겨 돌을 모아 보고, 돌 50·나무 50 에 닿을 수 있는지 대략 확인합니다.
r = await act('endday', { day: 2 });
check('3일차까지 진행', r.ok && r.day === 3, `day=${r.day}`);
st = r.state;
const k = countKinds(st);
check('3일차 돌이 28개 이상(리스폰 누적)', (k.stone || 0) >= 28, `stone=${k.stone || 0}`);
check('3일차 나무·묘목 자원이 충분(캘 수 있는 나무 14 + 묘목)', (k.tree || 0) >= 14 && (k.sapling || 0) >= 2);

console.log(`\n${pass}/${pass + failN} 통과`);
process.exit(failN ? 1 : 0);
