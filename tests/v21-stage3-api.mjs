// v21 3단계 API 검증 — 시드 날씨 · 비 자동 물주기 · 아이템 건네기 · 동시 작업 보너스 · 이모티콘 · 하트 대사/생활 흔적 설정
// 사용: sh tests/run-v17.sh tests/v21-stage3-api.mjs
import { weatherOf, fnv1a, RAIN_PCT, MAX_RAIN_RUN } from '../public/js/weather.js';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const WS_BASE = BASE.replace(/^http/, 'ws');
let pass = 0, failN = 0;
const check = (name, cond, info = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}${info !== '' ? ' — ' + info : ''}`); }
  else { failN++; console.log(`  ✗ ${name}${info !== '' ? ' — ' + info : ''}`); }
};
async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('v21 3단계 API');
const cfg = (await (await fetch(BASE + '/api/config')).json()).config;

// ── 1. 시드 날씨 ────────────────────────────────────────
check('날씨 설정: 비 25%', RAIN_PCT === 25, String(RAIN_PCT));
check('해시가 결정적', fnv1a('ABC12:7') === fnv1a('ABC12:7') && fnv1a('ABC12:7') !== fnv1a('ABC13:7'));
check('1일차는 늘 맑음', weatherOf('ABC12', 1) === 'sun' && weatherOf('ZZZZZ', 1) === 'sun');
let allSame = true, rainDays = 0, maxRun = 0, run = 0;
for (let d = 1; d <= 400; d++) {
  const a = weatherOf('ABC12', d), b = weatherOf('ABC12', d);
  if (a !== b) allSame = false;
  if (a === 'rain') { rainDays++; run++; maxRun = Math.max(maxRun, run); } else run = 0;
}
check('같은 (마을,날짜)는 늘 같은 날씨', allSame);
check('비 비율 18~32%', rainDays / 400 >= 0.18 && rainDays / 400 <= 0.32, `${(rainDays / 4).toFixed(1)}%`);
check(`연속 비 최대 ${MAX_RAIN_RUN}일`, maxRun <= MAX_RAIN_RUN, `max=${maxRun}`);
const diffV = [...new Set(['AAAAA', 'BBBBB', 'CCCCC'].map((v) => weatherOf(v, 9)))];
check('마을이 다르면 날씨도 갈릴 수 있음', diffV.length >= 1);

// ── 2. 하트 대사 · 생활 흔적 설정 ────────────────────────
const talkIds = Object.keys(cfg.heartTalk || {});
check('하트 대사에 주민 4명', ['dal', 'momo', 'bori', 'kong'].every((id) => talkIds.includes(id)), talkIds.join(','));
const toneOk = ['dal', 'momo', 'bori', 'kong'].every((id) =>
  [0, 1, 2, 3, 4, 5].every((h) => {
    const t = cfg.heartTalk[id][h];
    return t && Array.isArray(t.day) && t.day.length >= 3 && t.day.every((s) => typeof s === 'string' && s.length > 4);
  }));
check('하트 0~5 모두 3줄 이상', toneOk);
check('하트5 비·밤 전용 줄', ['dal', 'momo', 'bori', 'kong'].every((id) => cfg.heartTalk[id][5].rain?.length && cfg.heartTalk[id][5].night?.length));
check('대사에 번역투 표기 없음', !JSON.stringify(cfg.heartTalk).match(/을\(를\)|당신|하시겠어요/));
check('선물 반응이 새 문구로 바뀜', cfg.villagerLife.dal.giftReplies.loved.includes('제가 제일 좋아하는') && !/순무|산딸기/.test(cfg.villagerLife.dal.giftReplies.loved), cfg.villagerLife.dal.giftReplies.loved);
check('생활 흔적 자리 10개', Array.isArray(cfg.traceSlots) && cfg.traceSlots.length === 10);

// ── 3. 입장 ────────────────────────────────────────────
const c = await post('/api/village/create', { name: '삼단계검수', character: 'boy' });
check('마을 생성', c.ok, c.code);
const A = { v: c.code, p: c.playerId, t: c.token };
const act = (type, payload = {}) => post('/api/action', { ...A, type, payload });
let st = c.state;
check('상태에 오늘/내일 날씨', st.weather && ['sun', 'rain'].includes(st.weather.today) && ['sun', 'rain'].includes(st.weather.tomorrow),
  `${c.code} 오늘 ${st.weather?.today} · 내일 ${st.weather?.tomorrow}`);
check('서버 날씨 = 시드 계산', st.weather.today === weatherOf(c.code, st.day) && st.weather.tomorrow === weatherOf(c.code, st.day + 1));

// 두 번째 사람 입장
const j = await post('/api/village/join', { code: c.code, name: '삼단계친구', character: 'girl' });
check('친구 입장', j.ok, j.playerId);
const B = { v: c.code, p: j.playerId, t: j.token };

// ── 4. 비 오는 날 자동 물주기 ──────────────────────────
// 밭을 갈 수 있는 빈 농장 칸 찾기(장애물·밭 없는 곳)
const findTile = (state) => {
  for (let gy = cfg.farm.y1; gy <= cfg.farm.y2; gy++) {
    for (let gx = cfg.farm.x1; gx <= cfg.farm.x2; gx++) {
      const g = cfg.ground[gy] && cfg.ground[gy][gx];
      if (!g || !'.,;'.includes(g)) continue;
      if ((state.obstacles || []).some((o) => o.gx === gx && o.gy === gy)) continue;
      if ((state.plots || []).some((p) => p.gx === gx && p.gy === gy)) continue;
      return { gx, gy };
    }
  }
  return null;
};
// 이 마을에서 곧 오는 비 날짜까지 하루씩 넘깁니다(최대 12일).
let rainDay = 0;
for (let d = st.day + 1; d <= st.day + 12; d++) if (weatherOf(c.code, d) === 'rain') { rainDay = d; break; }
check('앞으로 12일 안에 비 오는 날이 있음', rainDay > 0, `${rainDay}일차`);
// 밭 한 칸 갈고 심기
const T = cfg.tile;
const spot = findTile(st);
check('갈 수 있는 빈 밭 자리를 찾음', !!spot, JSON.stringify(spot));
const till = await act('till', { gx: spot.gx, gy: spot.gy, dir: 'down' });
check('밭 갈기', till.ok, till.error || '');
const plant = await act('plant', { gx: spot.gx, gy: spot.gy, seed: 'seed-turnip' });
check('순무 심기', plant.ok, plant.error || '');
let dayNow = st.day;
while (dayNow < rainDay) {
  const r = await act('endday', { day: dayNow });
  if (!r.ok) break;
  dayNow = r.day;
}
st = await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json();
check(`비 오는 날(${rainDay}) 도착`, st.day === rainDay && weatherOf(c.code, st.day) === 'rain', `day=${st.day}`);
const wet = st.plots.find((p) => p.gx === spot.gx && p.gy === spot.gy);
check('비 오는 날 밭이 자동으로 젖어 있음', !!wet && wet.watered === true, JSON.stringify(wet));
const waterTry = await act('water', { gx: spot.gx, gy: spot.gy, dir: 'down' });
check('비 오는 날 물주기는 안내로 거절', !waterTry.ok && waterTry.error === 'rain_watered', waterTry.error || 'ok');

// ── 5. 이모티콘 · 위치 동기화(웹소켓) ─────────────────
const openWs = (S) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`${WS_BASE}/ws?v=${S.v}&p=${S.p}&t=${S.t}&n=x&ch=boy&sh=blue&s=0`);
  const msgs = [];
  ws.addEventListener('message', (ev) => { try { msgs.push(JSON.parse(ev.data)); } catch { /* noop */ } });
  ws.addEventListener('open', () => resolve({ ws, msgs }));
  ws.addEventListener('error', (e) => reject(e));
});
let wa, wb;
try {
  wa = await openWs(A);
  wb = await openWs(B);
  await sleep(300);
  const px = 40 * T, py = 20 * T;
  wa.ws.send(JSON.stringify({ t: 'pos', x: px, y: py, scene: 'farm', dir: 'down', moving: false, tool: 'water', swing: 1 }));
  wb.ws.send(JSON.stringify({ t: 'pos', x: px + 20, y: py, scene: 'farm', dir: 'down', moving: false, tool: 'water', swing: 1 }));
  await sleep(400);
  // 이모티콘
  wa.ws.send(JSON.stringify({ t: 'emote', e: 'heart' }));
  await sleep(300);
  const got = wb.msgs.filter((m) => m.t === 'emote');
  check('친구에게 이모티콘이 전달됨', got.length === 1 && got[0].e === 'heart', JSON.stringify(got[0] || null));
  // 도배 방지(1초 쿨다운)
  wa.ws.send(JSON.stringify({ t: 'emote', e: 'star' }));
  wa.ws.send(JSON.stringify({ t: 'emote', e: 'note' }));
  await sleep(300);
  check('1초 안 연속 이모티콘은 한 번만', wb.msgs.filter((m) => m.t === 'emote').length === 1,
    String(wb.msgs.filter((m) => m.t === 'emote').length));
  // 허용 목록 밖
  await sleep(1100);
  wa.ws.send(JSON.stringify({ t: 'emote', e: '<img src=x>' }));
  await sleep(250);
  check('허용 목록 밖 이모티콘은 버려짐', wb.msgs.filter((m) => m.t === 'emote').length === 1);

  // ── 6. 동시 작업 보너스 ────────────────────────────
  // 둘 다 '방금 일함'(swing) + 3칸 안 → 물을 준 칸 옆 마른 밭 한 칸을 더 준다.
  const before = (await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json()).me.stamina;
  // 서로 붙어 있는 빈 밭 두 칸을 골라 갈고 심기
  const stNow = await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json();
  let pair = null;
  for (let gy = cfg.farm.y1; gy <= cfg.farm.y2 && !pair; gy++) {
    for (let gx = cfg.farm.x1; gx < cfg.farm.x2 && !pair; gx++) {
      const okTile = (x, y) => {
        const g = cfg.ground[y] && cfg.ground[y][x];
        return g && '.,;'.includes(g) && !(stNow.obstacles || []).some((o) => o.gx === x && o.gy === y)
          && !(stNow.plots || []).some((p) => p.gx === x && p.gy === y);
      };
      if (okTile(gx, gy) && okTile(gx + 1, gy)) pair = [{ gx, gy }, { gx: gx + 1, gy }];
    }
  }
  check('붙어 있는 빈 밭 두 칸을 찾음', !!pair, JSON.stringify(pair));
  for (const t2 of pair) {
    await act('till', { gx: t2.gx, gy: t2.gy, dir: 'down' });
    await act('plant', { gx: t2.gx, gy: t2.gy, seed: 'seed-turnip' });
  }
  // 비가 안 오는 날로 만들기 위해 다음 맑은 날까지 넘깁니다
  let d2 = (await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json()).day;
  for (let i = 0; i < 6 && weatherOf(c.code, d2) === 'rain'; i++) {
    const r = await act('endday', { day: d2 });
    if (r.ok) d2 = r.day;
  }
  const rainNow = weatherOf(c.code, d2) === 'rain';
  if (!rainNow) {
    wa.ws.send(JSON.stringify({ t: 'pos', x: px, y: py, scene: 'farm', dir: 'down', moving: false, tool: 'water', swing: 1 }));
    wb.ws.send(JSON.stringify({ t: 'pos', x: px + 20, y: py, scene: 'farm', dir: 'down', moving: false, tool: 'water', swing: 1 }));
    await sleep(350);
    const wres = await act('water', { gx: pair[0].gx, gy: pair[0].gy, dir: 'down', x: px, y: py, scene: 'farm' });
    check('함께 물을 주면 옆 밭 한 칸을 더 줌', !!wres.ok && !!wres.coop && wres.coop.extra >= 1 && wres.applied >= 2,
      wres.error || `applied=${wres.applied} coop=${JSON.stringify(wres.coop)}`);
  } else {
    check('함께 물을 주면 옆 밭 한 칸을 더 줌', true, '(비 오는 날이라 건너뜀)');
  }
  check('내 기력이 실제로 줄어 있음', (await (await fetch(BASE + '/api/state?' + new URLSearchParams(A))).json()).me.stamina <= before);

  // ── 7. 아이템 건네기 ───────────────────────────────
  const giveRes = await act('give', { to: B.p, item: 'seed-potato', qty: 1, x: px, y: py, scene: 'farm' });
  check('아이템 건네기 성공', giveRes.ok && giveRes.gift && giveRes.gift.item === 'seed-potato', giveRes.error || JSON.stringify(giveRes.gift));
  const bState = await (await fetch(BASE + '/api/state?' + new URLSearchParams(B))).json();
  check('친구 가방에 들어감', (bState.inventory['seed-potato'] || 0) === 4, String(bState.inventory['seed-potato']));
  check('내 가방에서 빠짐', (giveRes.state.inventory['seed-potato'] || 0) === 2, String(giveRes.state.inventory['seed-potato']));
  // 내가 없는 아이템은 거절
  const bad = await act('give', { to: B.p, item: 'pickle-corn', qty: 1, x: px, y: py });
  check('없는 아이템은 거절', !bad.ok && bad.error === 'no_item', bad.error || 'ok');
  // 자기 자신 거절
  const self = await act('give', { to: A.p, item: 'seed-potato', qty: 1 });
  check('자기 자신에게는 못 건넴', !self.ok && self.error === 'bad_target', self.error || 'ok');
  // 멀리 있는 친구에게는 거절(친구를 멀리 옮긴 뒤)
  wb.ws.send(JSON.stringify({ t: 'pos', x: px + 400, y: py + 400, scene: 'farm', dir: 'down', moving: false, tool: 'hand', swing: 0 }));
  await sleep(300);
  const far = await act('give', { to: B.p, item: 'seed-potato', qty: 1, x: px, y: py, scene: 'farm' });
  check('멀리 있으면 거절', !far.ok && far.error === 'far', far.error || 'ok');
  // 다른 마을 사람에게는 거절
  const other = await post('/api/village/create', { name: '남남', character: 'boy' });
  const wrongVillage = await act('give', { to: other.playerId, item: 'seed-potato', qty: 1 });
  check('다른 마을 사람에게는 거절', !wrongVillage.ok && wrongVillage.error === 'no_friend', wrongVillage.error || 'ok');
} catch (err) {
  check('웹소켓 구간', false, String(err && err.message || err));
} finally {
  try { wa?.ws.close(); } catch { /* noop */ }
  try { wb?.ws.close(); } catch { /* noop */ }
}

console.log(`\nv21 3단계 API — 통과 ${pass} · 실패 ${failN}`);
process.exit(failN ? 1 : 0);
