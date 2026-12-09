// 포근한 마을 v17 — 마을 생활 동작의 동시 요청(경합) 테스트
// PR #1(마을 생활)과 PR #2(원자적 서버 동작)를 합치며 life.js 도 같은 원칙으로 고쳤습니다.
// 의뢰·선물·대화·회관 기부·절임통·낚시를 연타·동시에 보내도 동화·재고가 음수가 되거나
// 보상이 두 번 지급되지 않는지 확인합니다.
// 사용: sh tests/run-v17.sh tests/race-v17.mjs   (또는 sh tests/run-local.sh tests/race-v17.mjs)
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('v17 경합');
const created = await post('/api/village/create', { name: '유준', character: 'boy' });
const s1 = { v: created.code, p: created.playerId, t: created.token };
const joined = await post('/api/village/join', { code: created.code, name: '지은', character: 'girl' });
const s2 = { v: joined.code, p: joined.playerId, t: joined.token };
check('두 사람 입장', created.ok && joined.ok && !!created.state.life);

// ── 1. 의뢰 납품 연타 (같은 사람 6번 + 친구 동시) ──
{
  const st = await state(s1);
  const rq = st.life.requests[0];
  await act(s1, 'grant', { item: rq.item, qty: rq.qty });
  await act(s2, 'grant', { item: rq.item, qty: rq.qty });
  const [b1, b2] = [await state(s1), await state(s2)];
  const rs = await many(8, (i) => act(i % 4 === 3 ? s2 : s1, 'request', { slot: rq.slot }));
  const [a1, a2] = [await state(s1), await state(s2)];
  const paid = (a1.me.coins - b1.me.coins) + (a2.me.coins - b2.me.coins);
  const used = (inv(b1, rq.item) - inv(a1, rq.item)) + (inv(b2, rq.item) - inv(a2, rq.item));
  check('의뢰 연타 → 성공은 한 번', okCount(rs) === 1, `성공 ${okCount(rs)}`);
  check('의뢰 연타 → 보상은 한 번만', paid === rq.reward, `+${paid} (보상 ${rq.reward})`);
  check('의뢰 연타 → 재료는 한 번만 차감', used === rq.qty, `차감 ${used}`);
  check('의뢰 연타 → 재고 음수 없음', inv(a1, rq.item) >= 0 && inv(a2, rq.item) >= 0);
  const done = a1.life.requests.find((r) => r.slot === rq.slot);
  check('의뢰 연타 → 완료자가 실제 아이디로 기록', done.done && [s1.p, s2.p].includes(done.doneBy), String(done.doneBy));
}

// ── 2. 선물 연타 (하루 한 번) ──
{
  await act(s1, 'grant', { item: 'coffee', qty: 3 });
  const b = await state(s1);
  const rs = await many(6, () => act(s1, 'gift', { npc: 'dal', item: 'coffee' }));
  const a = await state(s1);
  check('선물 연타 → 성공은 한 번', okCount(rs) === 1, `성공 ${okCount(rs)}`);
  check('선물 연타 → 커피는 1개만 차감', inv(b, 'coffee') - inv(a, 'coffee') === 1, `${inv(b, 'coffee')}→${inv(a, 'coffee')}`);
  check('선물 연타 → 호감은 한 번만 (+14)', a.life.friends.dal.points - b.life.friends.dal.points === 14, `${b.life.friends.dal.points}→${a.life.friends.dal.points}`);
}
{
  // 가방에 1개뿐인데 두 주민에게 동시에 선물 → 하나만
  await act(s2, 'grant', { item: 'bread', qty: 1 });
  const b = await state(s2);
  const have = inv(b, 'bread');
  const rs = await Promise.all([act(s2, 'gift', { npc: 'momo', item: 'bread' }), act(s2, 'gift', { npc: 'bori', item: 'bread' })]);
  const a = await state(s2);
  check('마지막 1개를 두 주민에게 동시 선물 → 가진 만큼만', okCount(rs) <= have && inv(a, 'bread') >= 0, `성공 ${okCount(rs)} / 보유 ${have} → ${inv(a, 'bread')}`);
}

// ── 3. 대화 연타 (하루 첫 대화만 +2) ──
{
  const b = await state(s2);
  await many(6, () => act(s2, 'talk', { npc: 'dal' }));
  const a = await state(s2);
  check('대화 연타 → 호감은 한 번만 (+2)', a.life.friends.dal.points - b.life.friends.dal.points === 2, `${b.life.friends.dal.points}→${a.life.friends.dal.points}`);
}

// ── 4. 회관 기부 동시 (넘치지 않게 · 재고 음수 없음) ──
{
  const st = await state(s1);
  const need = st.life.hall.need.find((n) => n.item === 'wood');
  await act(s1, 'grant', { item: 'wood', qty: 20 });
  await act(s1, 'grant', { item: 'wood', qty: 20 });
  await act(s2, 'grant', { item: 'wood', qty: 20 });
  await act(s2, 'grant', { item: 'wood', qty: 20 });
  const [b1, b2] = [await state(s1), await state(s2)];
  await many(8, (i) => act(i % 2 ? s2 : s1, 'donate', { item: 'wood', qty: 10 }));
  const [a1, a2] = [await state(s1), await state(s2)];
  const got = a1.life.hall.need.find((n) => n.item === 'wood');
  const spent = (inv(b1, 'wood') - inv(a1, 'wood')) + (inv(b2, 'wood') - inv(a2, 'wood'));
  check('기부 동시 → 회관 나무는 필요량을 넘지 않음', got.have <= need.qty, `${got.have}/${need.qty}`);
  check('기부 동시 → 가방에서 나간 만큼만 회관에 쌓임', spent === got.have - need.have, `나감 ${spent} · 쌓임 ${got.have - need.have}`);
  check('기부 동시 → 재고 음수 없음', inv(a1, 'wood') >= 0 && inv(a2, 'wood') >= 0);
}
{
  // 동화 기부 연타 (2단계는 800G 필요) — 가진 것보다 더 내지 못하고, 필요량을 넘지 않음
  await act(s1, 'sethall', { stage: 1 });
  const st = await state(s2);
  await act(s2, 'grant', { coins: Math.max(0, 1000 - st.me.coins) });
  const b = await state(s2);
  const needB = b.life.hall.need.find((n) => n.item === 'coins');
  const rs = await many(6, () => act(s2, 'donate', { item: 'coins', qty: 300 }));
  const a = await state(s2);
  const needA = a.life.hall.need.find((n) => n.item === 'coins');
  check('동화 기부 연타 → 동화 음수 없음', a.me.coins >= 0, `${b.me.coins}→${a.me.coins} (성공 ${okCount(rs)})`);
  check('동화 기부 연타 → 낸 동화 = 회관에 쌓인 동화', b.me.coins - a.me.coins === needA.have - needB.have, `낸 ${b.me.coins - a.me.coins} · 쌓임 ${needA.have - needB.have}`);
  check('동화 기부 연타 → 필요량(800)을 넘지 않음', needA.have <= needA.qty, `${needA.have}/${needA.qty}`);
}

// ── 5. 절임통 구매 연타 (가진 동화만큼 · 자리 수만큼) ──
{
  await act(s1, 'sethall', { stage: 3 });
  const b = await state(s1);
  const price0 = b.life.jars.nextPrice;
  await act(s1, 'grant', { coins: Math.max(0, price0 + 200 - b.me.coins) });   // 첫 통만 살 수 있게
  const b2 = await state(s1);
  const rs = await many(6, () => act(s1, 'buyJar', {}));
  const a = await state(s1);
  check('절임통 연타 → 살 수 있는 만큼만 (1개)', okCount(rs) === 1 && a.life.jars.count === b.life.jars.count + 1, `성공 ${okCount(rs)} · ${b.life.jars.count}→${a.life.jars.count}`);
  check('절임통 연타 → 동화는 한 번만 차감', b2.me.coins - a.me.coins === price0, `${b2.me.coins}→${a.me.coins}`);
  check('절임통 연타 → 동화 음수 없음', a.me.coins >= 0);
}

// ── 6. 절임통 넣기 동시 (두 사람이 같은 통에) ──
{
  await act(s1, 'grant', { item: 'turnip', qty: 1 });
  await act(s2, 'grant', { item: 'turnip', qty: 1 });
  const [b1, b2] = [await state(s1), await state(s2)];
  const rs = await Promise.all([act(s1, 'jarPut', { slot: 0, item: 'turnip' }), act(s2, 'jarPut', { slot: 0, item: 'turnip' })]);
  const [a1, a2] = [await state(s1), await state(s2)];
  const used = (inv(b1, 'turnip') - inv(a1, 'turnip')) + (inv(b2, 'turnip') - inv(a2, 'turnip'));
  check('같은 절임통에 동시 넣기 → 한 사람만', okCount(rs) === 1, `성공 ${okCount(rs)}`);
  check('같은 절임통에 동시 넣기 → 순무는 1개만 차감', used === 1, `차감 ${used}`);
}

// ── 7. 낚시 릴 연타 (찌 하나에 물고기 하나) ──
{
  const c = await act(s2, 'fishCast', {});
  await sleep(1300);
  const b = await state(s2);
  const rs = await many(5, () => act(s2, 'fishReel', { success: true }));
  const a = await state(s2);
  const caught = rs.filter((r) => r.ok && r.fish && r.fish.caught).length;
  check('찌 하나에 릴 연타 → 물고기는 한 마리만', c.ok && caught === 1, `잡힘 ${caught}`);
  check('릴 연타 → 오늘 어획 수도 1만 증가', a.life.fishing.caught - b.life.fishing.caught === 1, `${b.life.fishing.caught}→${a.life.fishing.caught}`);
}

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} 통과`);
if (passed !== results.length) process.exit(1);
