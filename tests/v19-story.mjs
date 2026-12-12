// v19 스토리·콩이·세계관 API 검증 — E1~E4 진행 · 두 사람 모두 보상(먼저 한 사람 보너스 없음) · 동시 처리 · 콩이 등장/하트
// 사용: rm -f /tmp/cozy-v19-story.db && DB_FILE=/tmp/cozy-v19-story.db sh tests/run-v17.sh tests/v19-story.mjs
//  (E4 의 '전설 물고기를 잡은 다음 날' 조건은 확률이라, 같은 DB 파일에 도감 줄을 직접 넣어 재현합니다)
import { DatabaseSync } from 'node:sqlite';
import { sceneLines, STORY, VILLAGER_LIFE, HEART_REWARDS, VILLAGERS, makeRequests } from '../src/world.js';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const DB_FILE = process.env.DB_FILE || '';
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

console.log('v19 세계관 · 콩이 · 이야기 E1~E4');
const cfg = (await (await fetch(BASE + '/api/config')).json()).config;

// ── 데이터 ─────────────────────────────────────────────
check('지명 솔바람골·볕든들', cfg.places.village.name === '솔바람골 마을' && cfg.places.farm.name === '볕든들 우리 농장');
check('표지판 문구', cfg.maps.farm.objects.some((o) => o.type === 'sign' && /볕든들/.test(o.label || ''))
  && cfg.maps.farm.objects.some((o) => o.type === 'sign' && /솔바람골/.test(o.label || '')));
check('전설은 기존 황금잉어(fish7) — 새 물고기 없음', cfg.legend.fish === 'fish7' && Object.keys(cfg.fish).length === 8);
check('모모 대사에 옛말', VILLAGERS.momo.lines.morning.some((l) => l.includes('장마')));
// v22 — 마을이 52×58 로 넓어지고 큰길이 y33~35(3칸)이 되어, 콩이 우체국은 회관 문 앞(19,10),
//   큰길 입구는 (4,34) 로 옮겼습니다.
check('콩이 일과 = v22 좌표(회관 이동·큰길 3칸 반영)', VILLAGERS.kong.spots.office.x === 19 && VILLAGERS.kong.spots.office.y === 10
  && VILLAGERS.kong.spots.road.x === 4 && VILLAGERS.kong.spots.road.y === 34 && VILLAGERS.kong.appear === 'E1');
check('하트 0~5 대사 6칸 전부(모든 주민)', Object.values(VILLAGER_LIFE).every((v) => v.heartLines.length === 6 && v.heartLines.every((l) => l.length >= 1)));
check('콩이 하트 보상·선물 반응', HEART_REWARDS.kong?.length === 2 && ['loved', 'liked', 'neutral', 'disliked'].every((k) => VILLAGER_LIFE.kong.giftReplies[k]));
check('의뢰 게시판에 콩이 없음(규칙 그대로)', Array.from({ length: 40 }, (_, d) => makeRequests('ABCDE', d + 1, 4)).flat().every((r) => r.npc !== 'kong'));
check('이벤트 4개 · 장면 대사', STORY.length === 4 && STORY.every((e) => e.scenes.start.length >= 5));
check('E2 장면 원문', STORY[1].scenes.start.some((l) => l.text === '다리 밑에 황금잉어가 보이면 그해 풍년이래.'));
const solo = sceneLines(STORY[0].scenes.start, ['유준', null]);
const duo = sceneLines(STORY[0].scenes.start, ['유준', '지은']);
check('혼자면 p1 줄 건너뜀', solo.every((l) => l.who !== 'p1' && !l.text.includes('{p')) && solo.length < duo.length, `${solo.length}/${duo.length}`);
check('{p0} 치환', duo.some((l) => l.text.includes('유준 씨는 밭 쪽')));
check('초상화 표정 4종 · 선물 표정', cfg.faces.join() === 'base,smile,worry,surprise' && cfg.giftFaces.disliked === 'worry');

// ── 마을 만들기 ─────────────────────────────────────────
const c = await post('/api/village/create', { name: '유준', character: 'boy' });
const A = { v: c.code, p: c.playerId, t: c.token };
const j = await post('/api/village/join', { code: A.v, name: '지은', character: 'girl' });
const B = { v: A.v, p: j.playerId, t: j.token };
const act = (type, payload = {}, who = A) => post('/api/action', { ...who, type, payload });
const st = (who = A) => get('/api/state', who);
// 마을 날짜(villages.day)는 하루 끝내기로만 넘어가서, 같은 DB 파일에 직접 씁니다(테스트 전용).
if (!DB_FILE) { console.log('DB_FILE 이 필요합니다'); process.exit(1); }
const sql = (q, ...args) => { const db = new DatabaseSync(DB_FILE); try { return db.prepare(q).run(...args); } finally { db.close(); } };
const setDay = async (day) => sql('UPDATE villages SET day = ? WHERE code = ?', day, A.v);
const ev = (s, id) => s.life.story.events.find((e) => e.id === id);

let s = await st();
check('1일차엔 이야기 없음', s.life.story && s.life.story.events.length === 0);
let r = await act('talk', { npc: 'kong' });
check('E1 전엔 콩이에게 말 걸 수 없음', !r.ok && r.error === 'no_npc');
r = await act('story', { op: 'part', event: 'E1', part: 'A' });
check('시작 전 일은 안 됨', !r.ok && r.error === 'not_started');

// ── E1 새 우체부 ───────────────────────────────────────
await setDay(3);
s = await st();
check('3일차 E1 시작', ev(s, 'E1')?.state === 1 && ev(s, 'E1').seenStart === false);
check('이름표(슬롯 순서)', s.life.story.names[0] === '유준' && s.life.story.names[1] === '지은');
r = await act('story', { op: 'seen', event: 'E1', scene: 'start' });
check('장면 본 기록', r.ok && ev(r.state, 'E1').seenStart === true);
r = await act('talk', { npc: 'kong' });
check('E1 뒤 콩이와 대화', r.ok);
const momoBefore = s.life.friends.momo.points;
r = await act('story', { op: 'part', event: 'E1', part: 'A' });
check('일 A(모모에게 편지) — 한 사람 작은 호감', r.ok && r.story.part === 'A' && r.state.life.friends.momo.points === momoBefore + 2 && !r.story.completed);
r = await act('story', { op: 'part', event: 'E1', part: 'A' }, B);
check('같은 일은 한 번만', !r.ok && r.error === 'part_done', r.message);
r = await act('story', { op: 'part', event: 'E1', part: 'B' }, B);
check('일 B(친구) → 이야기 끝', r.ok && r.story.completed === true);
// 완료 보상은 그 사람이 다음에 상태를 읽을 때(지금은 방금 끝낸 지은의 응답) 한 번 들어옵니다.
const sa = await st();
const sb = await st(B);
check('완료 보상: 지은(끝낸 사람)은 그 응답에서 받음', r.state.life.story.rewardsNew.some((x) => x.event === 'E1') && sb.life.friends.kong.points === 6, `kong ${sb.life.friends.kong.points}`);
check('완료 보상: 유준도 같은 양(대화 +2 제외)', sa.life.story.rewardsNew.some((x) => x.event === 'E1') && sa.life.friends.kong.points - 2 === sb.life.friends.kong.points, `kong ${sa.life.friends.kong.points}`);
s = await st();
check('보상은 사람마다 한 번', s.life.story.rewardsNew.length === 0 && s.life.friends.kong.points === sa.life.friends.kong.points);
check('E1 끝 상태', ev(s, 'E1').done === true && ev(s, 'E1').parts.A.by === A.p && ev(s, 'E1').parts.B.by === B.p);

// ── E2 다리 난간 ───────────────────────────────────────
s = await st();
check('회관 1단계 전엔 E2 없음', !ev(s, 'E2'));
await act('sethall', { stage: 1 });
await setDay(7);
s = await st();
check('회관 1단계 + 7일차 → E2 시작', ev(s, 'E2')?.state === 1);
r = await act('story', { op: 'part', event: 'E2', part: 'A' });
check('나뭇가지 모자라면 안 됨', !r.ok && r.error === 'no_item', r.message);
await act('grant', { item: 'wood', qty: 12 });
const woodBefore = (await st()).inventory.wood || 0;
// 동시에 두 번 눌러도 재료는 한 번만
const [r1, r2] = await Promise.all([act('story', { op: 'part', event: 'E2', part: 'A' }), act('story', { op: 'part', event: 'E2', part: 'A' })]);
s = await st();
check('난간 고치기 — 동시 두 번이어도 한 번만', [r1, r2].filter((x) => x.ok).length === 1 && (s.inventory.wood || 0) === woodBefore - 10, `wood ${woodBefore}→${s.inventory.wood}`);
r = await act('story', { op: 'part', event: 'E2', part: 'B' });
check('낚시 일은 직접 못 함', !r.ok && r.error === 'fish_only');
await act('fishCast', {}, B); await sleep(1250);
r = await act('fishReel', { success: true }, B);
check('이벤트 중 물고기 → 일 B 자동 기록', r.ok && r.fish.caught && r.story?.event === 'E2' && r.story.completed === true, r.fish?.name);
s = await st();
check('E2 보상 둘 다(모모 호감)', s.life.story.rewardsNew.some((x) => x.event === 'E2') && r.state.life.story.rewardsNew.some((x) => x.event === 'E2'));
check('E2 끝', ev(s, 'E2').done);

// ── E3 회관 첫 저녁 ────────────────────────────────────
await act('sethall', { stage: 3 });
s = await st();
check('회관 3단계 → E3 시작', ev(s, 'E3')?.state === 1);
await act('grant', { item: 'potato', qty: 4 });
await act('grant', { item: 'fish1', qty: 1 }, B); await act('grant', { item: 'fish2', qty: 1 }, B);
r = await act('story', { op: 'part', event: 'E3', part: 'B' }, B);
check('물고기 아무거나 2마리', r.ok && Object.values(r.story.took).reduce((a, b) => a + b, 0) === 2, JSON.stringify(r.story?.took));
const breadA = s.inventory.bread || 0;
r = await act('story', { op: 'part', event: 'E3', part: 'A' });
check('감자 4개 → E3 끝', r.ok && r.story.completed);
s = await st();
check('E3 보상 빵 2개', (s.inventory.bread || 0) === breadA + 2);

// ── E4 다리 밑 황금빛 ──────────────────────────────────
s = await st();
check('황금잉어 전엔 E4 없음', !ev(s, 'E4'));
{
  sql('INSERT OR REPLACE INTO collection (player, item, first_day, count) VALUES (?,?,?,1)', B.p, 'fish7', 7);
  s = await st();
  check('잡은 날엔 아직(다음 날부터)', !ev(s, 'E4'));
  await setDay(8);
  s = await st();
  check('다음 날 E4 시작', ev(s, 'E4')?.state === 1);
  await act('grant', { item: 'corn', qty: 3 }, B); await act('grant', { item: 'strawberry', qty: 3 }, B);
  const coinsA = s.me.coins, coinsB = (await st(B)).me.coins;
  r = await act('story', { op: 'part', event: 'E4', part: 'A' }, B);
  const r4 = await act('story', { op: 'part', event: 'E4', part: 'B' }, B);
  check('한 사람이 일 둘 다 해도 됨', r.ok && r4.ok && r4.story.completed);
  const fa = await st(), fb = await st(B);
  check('보상 받는 그 응답에 동화가 바로 반영', r4.state.me.coins === coinsB + 300, `${r4.state.me.coins}`);
  check('E4 보상 300동화 — 두 사람 같게(먼저 한 사람 보너스 없음)', fa.me.coins === coinsA + 300 && fb.me.coins === coinsB + 300, `${coinsA}→${fa.me.coins} / ${coinsB}→${fb.me.coins}`);
  check('네 이야기 모두 끝', fa.life.story.events.length === 4 && fa.life.story.events.every((e) => e.done));
}

// ── 콩이 하트·선물 ─────────────────────────────────────
r = await act('gift', { npc: 'kong', item: 'bread' });
check('콩이 선물(빵 = 아주 좋아함)', r.ok && r.gift.taste === 'loved' && (r.gift.reply || '').length > 4, r.gift && r.gift.reply);

console.log(`\n${pass}/${pass + failN} 통과`);
if (failN) process.exit(1);
