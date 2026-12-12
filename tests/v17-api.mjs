// v17 API 검증 — 농장/마을 분리 · 호감도 · 의뢰 · 낚시 · 도감 · 절임통 · 회관 5단계(엔딩) · 0006 마이그레이션
// 사용: node tests/local-server.mjs & BASE=http://127.0.0.1:8787 node tests/v17-api.mjs
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
async function get(path, q) {
  const r = await fetch(BASE + path + '?' + new URLSearchParams(q));
  return r.json();
}

console.log('v17 API');
const cfg = (await (await fetch(BASE + '/api/config')).json()).config;
const health = await (await fetch(BASE + '/health')).json();
check('버전', /^v(17|18|19|20|21|22|23|24|25)/.test(health.version), health.version);
check('두 지도가 내려옴', cfg.maps && cfg.maps.farm && cfg.maps.village, Object.keys(cfg.maps || {}).join(','));
check('농장 지도 v22 확장(52×58)', cfg.maps.farm.w === 52 && cfg.maps.farm.ground.length === 58 && cfg.maps.farm.ground[0].length === 52);
check('마을 지도 v22 확장(52×58)', cfg.maps.village.w === 52 && cfg.maps.village.ground.length === 58 && cfg.maps.village.ground[0].length === 52);
check('농장 오른쪽 끝 큰길로 나감', cfg.maps.farm.ground[33][51] === ':' && cfg.maps.farm.ground[20][51] === '#');
check('마을 왼쪽 끝 큰길로 들어옴', cfg.maps.village.ground[33][0] === ':' && cfg.maps.village.ground[20][0] === '#');
check('농장 밭 영역이 옛 좌표를 품은 채 넓어짐', cfg.farm.x1 === 3 && cfg.farm.y1 === 11 && cfg.farm.x2 >= 31 && cfg.farm.y2 >= 32, JSON.stringify(cfg.farm));
check('밭 칸이 옛 지도와 같은 땅', cfg.ground[20].slice(3, 32) === cfg.maps.farm.ground[20].slice(3, 32));
const vObjs = cfg.maps.village.objects;
check('상점·회관·게시판은 마을에', ['shop', 'hall', 'board'].every((t) => vObjs.some((o) => o.type === t)));
check('집·출하 상자는 농장에', cfg.maps.farm.objects.filter((o) => o.type === 'house').length === 2 && cfg.maps.farm.objects.some((o) => o.type === 'bin'));
check('주민 일과 지점이 모두 마을 안 + 막히지 않은 땅', Object.values(cfg.villagers).every((v) => Object.values(v.spots).every((s) => {
  const c = cfg.maps.village.ground[s.y][s.x];
  return s.x >= 2 && s.x < cfg.maps.village.w && c !== '#' && c !== '~';
})));
check('물고기 8종', Object.keys(cfg.fish).length === 8);
check('회관 5단계', cfg.hallStages.length === 5 && cfg.hallStages[4].effect.includes('엔딩'));

// ── 입장
const c = await post('/api/village/create', { name: '유준', character: 'boy' });
check('마을 생성', c.ok, c.code);
const A = { v: c.code, p: c.playerId, t: c.token };
const act = (type, payload = {}, who = A) => post('/api/action', { ...who, type, payload });
let st = c.state;
check('life 상태 포함', !!st.life, Object.keys(st.life || {}).join(','));
check('기본 최대 기력 100', st.me.maxStamina === 100);
check('첫날 의뢰 3개', st.life.requests.length === 3, st.life.requests.map((r) => `${r.npc}:${r.item}×${r.qty}`).join(' '));
check('첫날 첫 의뢰는 나뭇가지 4', st.life.requests[0].item === 'wood' && st.life.requests[0].qty === 4);
check('주민 3명 호감도 0', Object.values(st.life.friends).every((f) => f.points === 0));
check('회관 0단계, 다음은 1단계', st.life.hall.stage === 0 && st.life.hall.next.stage === 1);

// ── 대화
let r = await act('talk', { npc: 'dal' });
check('대화 +2', r.ok && r.heart.gained === 2 && r.state.life.friends.dal.points === 2);
r = await act('talk', { npc: 'dal' });
check('같은 날 두 번째 대화는 0', r.ok && r.heart.gained === 0);

// ── 선물
await act('grant', { item: 'coffee', qty: 10 });
r = await act('gift', { npc: 'dal', item: 'coffee' });
check('좋아하는 선물 +14', r.ok && r.gift.taste === 'loved' && r.heart.gained === 14, r.gift && r.gift.reply);
r = await act('gift', { npc: 'dal', item: 'coffee' });
check('선물은 하루 한 번', !r.ok && r.error === 'gifted');
r = await act('gift', { npc: 'bori', item: 'seed-turnip' });
check('씨앗은 선물 불가', !r.ok && r.error === 'bad_item');

// ── 의뢰
const req0 = st.life.requests[0];
r = await act('request', { slot: 0 });
check('재료가 모자라면 납품 불가', !r.ok && r.error === 'no_item', r.message);
await act('grant', { item: req0.item, qty: req0.qty });
const coinsBefore = (await get('/api/state', A)).me.coins;
r = await act('request', { slot: 0 });
check('의뢰 납품 → 보상', r.ok && r.state.me.coins === coinsBefore + req0.reward, `+${req0.reward}`);
check('의뢰 납품 → 주민 호감 +6', r.heart && r.heart.gained === 6);
check('의뢰 완료 표시', r.state.life.requests[0].done);
r = await act('request', { slot: 0 });
check('같은 의뢰 두 번 불가', !r.ok && r.error === 'done');

// ── 낚시
r = await act('fishCast', {});
check('찌 던지기 → 난이도만 공개', r.ok && r.cast && r.cast.tier && r.cast.bar && !r.cast.id, JSON.stringify(r.cast));
r = await act('fishReel', { success: true });
check('너무 빨리 올리면 놓침 (치트 방지)', !r.ok && r.error === 'too_fast');
r = await act('fishCast', {});
await sleep(1300);
r = await act('fishReel', { success: true });
check('낚시 성공 → 물고기 획득', r.ok && r.fish.caught && cfg.fish[r.fish.id], r.fish && `${r.fish.name}(${r.fish.tier})`);
check('처음 잡으면 NEW', r.fish && r.fish.isNew === true);
check('도감 등록', r.state.life.collection[r.fish.id] && r.state.life.collection[r.fish.id].count === 1);
check('전설 물고기는 아직 안 나옴', r.fish.tier !== 'legend');
r = await act('fishCast', {});
r = await act('fishReel', { success: false });
check('놓쳐도 손해 없음', r.ok && r.fish.caught === false);
let caught = (await get('/api/state', A)).life.fishing.caught;
for (let i = caught; i < 4; i++) { await act('fishCast', {}); await sleep(1250); await act('fishReel', { success: true }); }
r = await act('fishCast', {});
check('1~3일차 하루 4마리 상한', !r.ok && r.error === 'fish_cap', r.message);

// ── 회관 1단계: 기부 → 최대 기력 120
await act('grant', { item: 'wood', qty: 20 }); await act('grant', { item: 'wood', qty: 15 });
await act('grant', { item: 'stone', qty: 20 }); await act('grant', { item: 'fiber', qty: 15 });
r = await act('donate', { item: 'wood', qty: 10 });
check('부분 기부', r.ok && r.donated.qty === 10 && r.state.life.hall.need.find((n) => n.item === 'wood').have === 10);
r = await act('donate', { item: 'turnip' });
check('필요 없는 물건은 기부 불가', !r.ok && r.error === 'not_needed');

// 친구 입장 — 함께 채우기
const j = await post('/api/village/join', { code: A.v, name: '지은', character: 'girl' });
check('친구 입장', j.ok);
const B = { v: A.v, p: j.playerId, t: j.token };
await act('grant', { item: 'wood', qty: 20 }, B);
r = await act('donate', { item: 'wood', qty: 99 }, B);
check('친구 기부는 남은 만큼만 받음', r.ok && r.donated.qty === 20, `받은 수 ${r.donated && r.donated.qty}`);
const woodLeftB = r.state.inventory.wood || 0;
check('넘친 재료는 친구 가방에 남음', woodLeftB >= 2, `남은 나무 ${woodLeftB}`);
await act('donate', { item: 'stone' });
r = await act('donate', { item: 'fiber' });
check('1단계 완성', r.ok && r.finished && r.finished.stage === 1, r.finished && r.finished.unlockText);
check('최대 기력 120', r.state.me.maxStamina === 120 && r.state.life.maxStamina === 120);
check('장부에 두 사람 기록', new Set(r.state.life.hall.ledger.map((l) => l.player)).size === 2);
r = await act('endday', {});
check('다음 날 기력 120까지 회복', r.state.me.stamina === 120, r.state.me.stamina);

// ── 회관 2단계 → 의뢰 4개
await act('grant', { item: 'stone', qty: 20 }); await act('grant', { item: 'stone', qty: 10 });
await act('grant', { item: 'wood', qty: 20 }); await act('grant', { coins: 2000 });
await act('donate', { item: 'stone' }); await act('donate', { item: 'wood' });
r = await act('donate', { item: 'coins', qty: 800 });
check('2단계 완성 (동화 기부)', r.ok && r.finished && r.finished.stage === 2);
r = await act('endday', {});
check('2단계 → 의뢰 하루 4개', r.state.life.requests.length === 4);

// ── 절임통 (3단계 필요)
r = await act('buyJar', {});
check('3단계 전엔 절임통 못 삼', !r.ok && r.error === 'locked');
await act('sethall', { stage: 3 });
await act('grant', { coins: 3000 });
r = await act('buyJar', {});
check('절임통 1호 800', r.ok && r.jar.price === 800 && r.state.life.jars.count === 1 && r.state.life.jars.nextPrice === 1200);
await act('grant', { item: 'turnip', qty: 2 });
r = await act('jarPut', { slot: 0, item: 'turnip' });
check('작물 넣기', r.ok && r.state.life.jars.slots[0].item === 'turnip' && !r.state.life.jars.slots[0].ready);
r = await act('jarTake', { slot: 0 }, B);
check('친구 절임은 못 꺼냄', !r.ok && (r.error === 'not_mine'));
r = await act('jarTake', { slot: 0 });
check('자고 나야 익음', !r.ok && r.error === 'not_ready');
await act('endday', {});
r = await act('jarTake', { slot: 0 });
check('다음 날 절임 완성', r.ok && r.jarTake.item === 'pickle-turnip' && (r.state.inventory['pickle-turnip'] || 0) === 1);
check('절임 값 = 작물 ×3', cfg.items['pickle-turnip'].price === cfg.items.turnip.price * 3);
check('절임도 도감에', !!r.state.life.collection['pickle-turnip']);

// ── 호감도 하트 보상 (3하트)
let lastHeart = null;
for (let d = 0; d < 4; d++) {
  await act('grant', { item: 'bread', qty: 1 });
  const g = await act('gift', { npc: 'bori', item: 'bread' });
  const t = await act('talk', { npc: 'bori' });
  lastHeart = t.heart && t.heart.rewards.length ? t.heart : (g.heart && g.heart.rewards.length ? g.heart : lastHeart);
  await act('endday', {});
}
st = await get('/api/state', A);
check('보리 하트 3개 이상', st.life.friends.bori.hearts >= 3, `${st.life.friends.bori.points}점`);
check('3하트 보상 지급 (씨앗)', lastHeart && lastHeart.rewards.some((x) => x.hearts === 3) && (st.inventory['seed-corn'] || 0) >= 3, lastHeart && lastHeart.rewards.map((x) => x.text).join(' / '));

// ── 4단계 → 전설 물고기 해금 · 5단계 → 엔딩
await act('sethall', { stage: 4 });
st = await get('/api/state', A);
check('4단계 → 전설 물고기 해금 표시', st.life.fishing.legend === true);
const needs5 = cfg.hallStages[4].needs;
for (const [item, qty] of Object.entries(needs5)) {
  if (item === 'coins') { await act('grant', { coins: 5000 }); await act('grant', { coins: 1000 }); }
  else { await act('grant', { item, qty }); }
}
let fin = null;
for (const item of Object.keys(needs5)) {
  const d = await act('donate', { item });
  if (d.finished) fin = d.finished;
}
check('5단계 완성 → 엔딩', fin && fin.ending === true && fin.stage === 5, fin && fin.unlockText);
st = await get('/api/state', A);
check('엔딩 날 기록', st.life.hall.done && st.life.hall.endingDay > 0, `day ${st.life.hall.endingDay}`);
r = await act('donate', { item: 'wood' });
check('다 고친 뒤 기부는 안 받음', !r.ok && r.error === 'done');

// ── 기존 기능 회귀
r = await act('clear', { gx: 99, gy: 99 });
check('밭 밖 좌표 거부 (회귀)', !r.ok && r.error === 'bad_tile');

// ── 마이그레이션 원칙
const mig = fs.readFileSync(new URL('../migrations/0006_v17_village_life.sql', import.meta.url), 'utf8');
const code = mig.replace(/--.*$/gm, '');
check('0006 에 DROP/DELETE 없음', !/\b(DROP|DELETE)\b/i.test(code));
check('0006 은 CREATE TABLE IF NOT EXISTS 만', (code.match(/CREATE TABLE/g) || []).length === (code.match(/CREATE TABLE IF NOT EXISTS/g) || []).length);
check('0006 은 기존 마을에 진행 행을 채움', /INSERT OR IGNORE INTO village_meta[\s\S]*FROM villages/.test(code));

console.log(`\n${pass}/${pass + failN} 통과`);
process.exit(failN ? 1 : 0);
