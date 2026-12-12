// v23 — 새 휴식 자리(모닥불·돗자리) 서버 판정: 회복량 · 저녁 보너스 · 하루 한 번 · 자리 고르기
// 사용: sh tests/run-local.sh tests/v23-rest.mjs
const base = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { fail++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
const post = async (path, body) => (await fetch(base + path, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
})).json();
const created = await post('/api/village/create', { name: '유준', character: 'boy', shirt: 'blue' });
const s = { v: created.code, p: created.playerId, t: created.token };
const auth = { v: s.v, p: s.p, t: s.t };
const act = (type, payload = {}) => post('/api/action', { ...auth, type, payload });
const state = async () => {
  const u = new URL(base + '/api/state');
  u.searchParams.set('v', s.v); u.searchParams.set('p', s.p); u.searchParams.set('t', s.t);
  return (await fetch(u)).json();
};

const cfg = (await (await fetch(base + '/api/config')).json()).config;
check('설정에 휴식 표가 내려옴', !!cfg.restGain?.campfire && !!cfg.restAnchor?.picnic && !!cfg.restReach?.campfire,
  JSON.stringify(cfg.restGain));

// 기력을 0으로 떨어뜨리기 위해 몸으로 쓰지 않고, 그냥 현재 기력이 100이므로 '가득 참' 판정부터 확인
const full = await act('rest', { x: 19 * 16 + 16, y: 50 * 16 + 8 });
check('기력이 가득이면 쉬지 못함', full.ok === false && full.error === 'full', JSON.stringify(full).slice(0, 80));

// 기력을 1로 만든다 — 서버 API 로 기력을 깎는 길이 없으므로 밭을 갈아 기력을 쓴다(모닥불 자리와 무관).
// 대신 '기력이 모자라 갈 수 없는' 경우를 피하려고, 상태에서 지금 기력을 읽어 판단한다.
const st0 = await state();
const stm = st0.me?.stamina ?? 100;

// 농장에서 밭을 갈아 기력을 40 아래로 떨어뜨린다(휴식 판정은 마을 좌표만 보므로 좌표는 마을 기준).
// 기력을 쓰려고 농장 밭을 갑니다(휴식 판정은 마을 좌표만 보므로 서로 영향 없음).
const farm = cfg.farm;
let tilled = 0;
for (let gy = farm.y1; gy <= farm.y2 && tilled < 40; gy++) {
  for (let gx = farm.x1; gx <= farm.x2 && tilled < 40; gx++) {
    const r = await act('till', { gx, gy });
    if (r.ok) tilled++;
  }
}
const st1 = await state();
const low = st1.me?.stamina ?? 0;
check('기력을 써서 80 아래로 떨어뜨림', low < 80, `${stm} → ${low} (밭 ${tilled})`);

const campfire = await act('rest', { x: 19 * 16 + 16, y: 50 * 16 + 8 });
check('모닥불 자리에서 쉼 — 낮 회복 24', campfire.ok === true && campfire.rest?.kind === 'campfire' && campfire.rest.gain >= 24,
  JSON.stringify(campfire).slice(0, 160));

const again = await act('rest', { x: 19 * 16 + 16, y: 50 * 16 + 8 });
check('같은 자리는 하루 한 번', again.ok === false && again.error === 'rested', JSON.stringify(again).slice(0, 100));

const picnic = await act('rest', { x: 8 * 16 + 24, y: 50 * 16 + 16 });
check('돗자리에서 쉼 — 회복 14', picnic.ok === true && picnic.rest?.kind === 'picnic' && picnic.rest.gain === 14,
  JSON.stringify(picnic).slice(0, 160));

const bench = await act('rest', { x: 15 * 16 + 16, y: 18 * 16 + 8 });
check('광장 벤치도 그대로 동작', bench.ok === true && bench.rest?.kind === 'bench' && bench.rest.gain === 18,
  JSON.stringify(bench).slice(0, 160));

const far = await act('rest', { x: 30 * 16, y: 8 * 16 });
check('자리에서 멀면 쉬지 못함', far.ok === false && far.error === 'far', JSON.stringify(far).slice(0, 80));

console.log(`\nv23 휴식 — 통과 ${pass} · 실패 ${fail}`);
process.exit(fail ? 1 : 0);
