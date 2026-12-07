// 데모 마을 시드 (TEST_MODE=1 배포에서만 동작)
// 사용: BASE=https://... node tests/seed-demo.mjs
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';

async function api(path, body) {
  const res = await fetch(BASE + path, body ? {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  } : {});
  return res.json();
}

const A = await api('/api/village/create', { name: '유준', character: 'boy', color: 'blue' });
if (!A.ok) throw new Error('create failed');
const code = A.code;
const B = await api('/api/village/join', { code, name: '지우', character: 'girl', color: 'peach' });
if (!B.ok) throw new Error('join failed');

const sessA = { v: code, p: A.playerId, t: A.token };
const sessB = { v: code, p: B.playerId, t: B.token };
const act = (s, type, payload = {}) => api('/api/action', { ...s, type, payload });

await act(sessA, 'grant', { coins: 6000 });
await act(sessB, 'grant', { coins: 1200 });

// 채집 → 선물 (달이 3, 모모 2, 보리 2)
const spots = { s1: 'i-flower', s2: 'i-flower', s3: 'i-flower', s4: 'i-berry', s5: 'i-berry', s9: 'i-mushroom', s10: 'i-mushroom' };
for (const [spot, item] of Object.entries(spots)) {
  await act(sessA, 'collect', { spot });
}
await act(sessA, 'gift', { villager: 'dari', item: 'i-flower' });
await act(sessA, 'gift', { villager: 'dari', item: 'i-flower' });
await act(sessA, 'gift', { villager: 'dari', item: 'i-flower' });
await act(sessA, 'gift', { villager: 'momo', item: 'i-berry' });
await act(sessA, 'gift', { villager: 'momo', item: 'i-berry' });
await act(sessA, 'gift', { villager: 'bori', item: 'i-mushroom' });
await act(sessA, 'gift', { villager: 'bori', item: 'i-mushroom' });

// 증축
await act(sessA, 'expand');

// 가구 구입
const buy = ['f-bed', 'f-sofa', 'f-table', 'f-shelf', 'f-plant', 'f-rug', 'f-lamp', 'f-guitar', 'f-teatable', 'f-clock', 'f-chair', 'f-dresser'];
for (const item of buy) await act(sessA, 'buy', { item });

const st = (await api(`/api/state?v=${code}&p=${A.playerId}&t=${A.token}`));
const house = st.houses.find((h) => h.id === st.me.houseId);

const layout = [
  ['f-shelf', 58, 74, 0], ['f-teatable', 190, 96, 0], ['f-clock', 300, 40, 0],
  ['f-plant', 372, 96, 0], ['f-lamp', 150, 130, 0],
  ['f-bed', 82, 250, 0], ['f-guitar', 176, 200, 0], ['f-sofa', 330, 200, 0],
  ['f-rug', 232, 300, 0], ['f-table', 300, 340, 0], ['f-chair', 360, 400, 0], ['f-dresser', 70, 400, 0],
];
for (const [item, x, y, rot] of layout) {
  const r = await act(sessA, 'place', { item, x, y, rot });
  if (!r.ok) console.log('place fail', item, r.message);
}

// 지우 집에도 몇 개
for (const item of ['f-rug', 'f-chair', 'f-plant', 'f-table']) await act(sessB, 'buy', { item });
const stB = await api(`/api/state?v=${code}&p=${B.playerId}&t=${B.token}`);
const houseB = stB.houses.find((h) => h.id === stB.me.houseId);
for (const [item, x, y] of [['f-rug', 144, 168], ['f-plant', 60, 60], ['f-table', 220, 90], ['f-chair', 144, 220]]) {
  const r = await act(sessB, 'place', { item, x, y, rot: 0 });
  if (!r.ok) console.log('B place fail', item, r.message);
}

const final = await api(`/api/state?v=${code}&p=${A.playerId}&t=${A.token}`);
fs.writeFileSync('tests/demo-session.json', JSON.stringify({
  code, a: sessA, b: sessB,
  houses: final.houses,
  affinity: final.affinity,
  hearts: final.hearts,
  coins: final.me.coins,
  furniture: final.furniture.length,
}, null, 2));
console.log('demo village', code, 'furniture', final.furniture.length, 'hearts', final.hearts, 'coins', final.me.coins);
