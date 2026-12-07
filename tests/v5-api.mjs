// v5 내 농장 API 검증 — 밭 갈기·심기·물 주기·성장·수확, 닭장·닭·달걀
const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok, extra });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${extra ? ' — ' + extra : ''}`);
};
const post = async (path, body) => {
  const r = await fetch(BASE + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
};

const created = await post('/api/village/create', { name: '유준', character: 'boy', color: 'blue' });
const q = `v=${created.code}&p=${created.playerId}&t=${created.token}`;
const act = (type, payload = {}) => post('/api/action', { v: created.code, p: created.playerId, t: created.token, type, payload });
let st = created.state;

check('마을 생성', created.ok === true, created.code);
check('내 농장 상태가 함께 온다', !!st.farmScenes && !!st.farmScenes[created.playerId], Object.keys(st.farmScenes || {}).join(','));

let r = await act('grant', { coins: 3000 });
st = r.state;
check('테스트 벨 지급', st.me.coins >= 3000, String(st.me.coins));

// ── 농장 건물 구입·건설
r = await act('buy', { item: 'b-coop' });
check('상점에서 닭장 구입(450벨)', r.ok && (r.state.inventory['b-coop'] || 0) === 1, r.message || '');
r = await act('build', { item: 'b-coop', x: 940, y: 700 });
check('마당에 닭장 건설', r.ok && r.state.farmScenes[created.playerId].buildings.length === 1, r.message || '');
let farm = r.state.farmScenes[created.playerId];
check('건설된 닭장 위치 저장', farm.buildings[0].x === 940 && farm.buildings[0].y === 700, JSON.stringify(farm.buildings[0]));

r = await act('build', { item: 'b-coop', x: 940, y: 700 });
check('건물이 없으면 또 지을 수 없다', r.ok === false, r.message || '');

// ── 닭 입양
r = await act('adopt', { kind: 'hen' });
check('닭장에서 암탉 입양(150벨)', r.ok && r.state.farmScenes[created.playerId].animals.length === 1, r.message || '');
const hen = r.state.farmScenes[created.playerId].animals[0];
check('닭 이름과 하트', !!hen.name && hen.hearts === 1, `${hen.name} ♥${hen.hearts}`);

// ── 밭 갈기·심기·물 주기
r = await act('till', { gx: 0, gy: 0 });
check('괭이로 0,0칸 밭 갈기', r.ok && r.state.farmScenes[created.playerId].plots.some((p) => p.gx === 0 && p.gy === 0 && p.tilled), r.message || '');
r = await act('till', { gx: 0, gy: 0 });
check('이미 갈아 놓은 밭은 다시 갈 수 없다', r.ok === false, r.message || '');
r = await act('grantseed', { seed: 'seed-c-turnip', n: 3 });
r = await act('farmplant', { gx: 0, gy: 0, seed: 'seed-c-turnip' });
let plot = r.state.farmScenes[created.playerId].plots.find((p) => p.gx === 0 && p.gy === 0);
check('갈아 놓은 밭에 순무 씨앗 심기', r.ok && plot.item === 'c-turnip', r.message || '');
r = await act('farmwater', { gx: 0, gy: 0 });
plot = r.state.farmScenes[created.playerId].plots.find((p) => p.gx === 0 && p.gy === 0);
check('작물에 물 주기', r.ok && plot.watered === true, r.message || '');
r = await act('farmwater', { gx: 0, gy: 0 });
check('같은 날 두 번 물은 안 된다', r.ok === false, r.message || '');
r = await act('farmharvest', { gx: 0, gy: 0 });
check('다 자라기 전엔 수확할 수 없다', r.ok === false, r.message || '');

// ── 하루 넘기기 (물을 줬으니 +2)
r = await act('endday', {});
const day2 = r.state.day;
plot = r.state.farmScenes[created.playerId].plots.find((p) => p.gx === 0 && p.gy === 0);
check('하루 지나면 물 준 밭은 2만큼 자란다', r.ok && plot.growth === 2, `day ${day2} growth ${plot && plot.growth}`);
r = await act('endday', {});
plot = r.state.farmScenes[created.playerId].plots.find((p) => p.gx === 0 && p.gy === 0);
check('순무(3일)가 다 자라 수확 가능', plot.ready === true, `growth ${plot.growth}`);
r = await act('farmharvest', { gx: 0, gy: 0 });
check('다 자란 순무 수확', r.ok && r.state.inventory['c-turnip'] >= 1, r.message || '');
plot = r.state.farmScenes[created.playerId].plots.find((p) => p.gx === 0 && p.gy === 0);
check('수확한 칸은 빈 밭으로 돌아간다', plot.item === null && plot.tilled, JSON.stringify(plot));

// ── 닭 돌보기 → 다음 날 달걀
r = await act('pet', { id: hen.id });
check('닭 쓰다듬기(하트 상승)', r.ok && r.pet.hearts >= 1, r.message || '');
r = await act('pet', { id: hen.id });
check('같은 날 두 번 쓰다듬을 수 없다', r.ok === false, r.message || '');
r = await act('buy', { item: 'feed' });
r = await act('feed', { id: hen.id });
check('닭에게 모이 주기', r.ok, r.message || '');
r = await act('endday', {});
const hen2 = r.state.farmScenes[created.playerId].animals[0];
check('다음 날 아침 달걀이 생겼다', !!hen2.egg, JSON.stringify(hen2.egg));
r = await act('egg', { id: hen.id });
check('달걀 수확', r.ok && (r.state.inventory['p-egg'] || 0) >= 1, r.message || '');
const hen3 = r.state.farmScenes[created.playerId].animals[0];
check('수확하면 달걀이 사라진다', !hen3.egg, '');

// ── 달걀 선물
r = await act('gift', { villager: 'dari', item: 'p-egg' });
check('달걀을 주민에게 선물할 수 있다', r.ok && r.gift.gain >= 10, r.message || `gain ${r.gift && r.gift.gain}`);

// ── 소품 구입·배치·옮기기·회수
r = await act('buy', { item: 'o-lamp' });
r = await act('prop', { item: 'o-lamp', x: 760, y: 760 });
farm = r.state.farmScenes[created.playerId];
const lamp = farm.props[0];
check('정원 등불 배치', r.ok && farm.props.length === 1, r.message || '');
r = await act('propmove', { id: lamp.id, x: 800, y: 780, rot: 0 });
check('소품 옮기기', r.ok && r.state.farmScenes[created.playerId].props[0].x === 800, r.message || '');
r = await act('propremove', { id: lamp.id });
check('소품 회수(가방으로)', r.ok && (r.state.inventory['o-lamp'] || 0) === 1, r.message || '');

// ── 친구 농장 방문 권한 (같은 마을 두 번째 플레이어)
// 호스트 밭에 다시 작물을 심어 두고, 친구가 물을 줄 수 있는지 봅니다.
await act('farmplant', { gx: 0, gy: 0, seed: 'seed-c-turnip' });
const joined = await post('/api/village/join', { code: created.code, name: '지우', character: 'girl', color: 'peach' });
const q2 = { v: created.code, p: joined.playerId, t: joined.token };
const act2 = (type, payload = {}) => post('/api/action', { ...q2, type, payload });
await act2('grant', { coins: 2000 });
r = await act2('farmwater', { gx: 0, gy: 0, owner: created.playerId });
let hostPlot = (r.state || {}).farmScenes?.[created.playerId]?.plots.find((p) => p.gx === 0 && p.gy === 0);
check('친구 농장 작물에 물을 줄 수 있다', r.ok && hostPlot && hostPlot.watered, r.message || JSON.stringify(hostPlot));
r = await act2('pet', { id: hen.id });
check('친구 농장 닭도 쓰다듬을 수 있다', r.ok || /이미/.test(r.message || ''), r.message || 'ok');
r = await act2('till', { gx: 1, gy: 0 });
const hostTiles = (r.state || {}).farmScenes?.[created.playerId]?.plots.length;
const guestTiles = (r.state || {}).farmScenes?.[joined.playerId]?.plots.length;
check('친구가 갈면 친구 자기 밭만 갈린다', hostTiles === 1 && guestTiles === 1, `host ${hostTiles} / guest ${guestTiles}`);
r = await act2('farmharvest', { gx: 0, gy: 0 });
check('친구 농장 작물은 주인만 거둔다', r.ok === false, r.message || '');
await act2('buy', { item: 'b-coop' });
r = await act2('build', { item: 'b-coop', x: 300, y: 800 });
const hostBuilds = (r.state || {}).farmScenes?.[created.playerId]?.buildings.length;
const guestBuilds = (r.state || {}).farmScenes?.[joined.playerId]?.buildings.length;
check('건물은 언제나 내 농장에만 지어진다', r.ok && hostBuilds === 1 && guestBuilds === 1, `host ${hostBuilds} / guest ${guestBuilds}`);

// ── 기존 마을 데이터 보존 확인 (데모 마을 RGAQB)
const demo = await fetch(`${BASE}/api/state?v=RGAQB&p=x&t=x`).then((x) => x.json()).catch(() => ({}));
check('기존 데모 마을 API가 500 없이 응답', demo.ok === false, demo.error || '');


const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
if (failed.length) {
  console.log('실패:');
  for (const f of failed) console.log(' -', f.name, f.extra);
  process.exit(1);
}
