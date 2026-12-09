// 포근한 마을 v17 — 마을 생활 서버 로직
// 주민 호감도 · 의뢰 게시판 · 낚시 · 도감 · 절임통 · 마을 회관 5단계(엔딩)
// 모든 지급은 서버가 계산합니다. 클라이언트는 결과만 받습니다.
import {
  ITEMS, CROPS, FISH, FISH_TIERS, FISHING, PICKLES, JARS, FRIENDSHIP, VILLAGER_LIFE, HEART_REWARDS,
  HALL_STAGES, fishCap, pickFish, giftTaste, heartsOf, maxStaminaFor, makeRequests,
} from './world.js';

const VILLAGERS_IDS = Object.keys(VILLAGER_LIFE);

// ── 공용 ───────────────────────────────────────────────
export async function villageMeta(env, village) {
  let row = await env.DB.prepare('SELECT * FROM village_meta WHERE village = ?').bind(village).first();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO village_meta (village, hall_stage, ending_day, jars, updated) VALUES (?,0,0,0,?)')
      .bind(village, Date.now()).run();
    row = await env.DB.prepare('SELECT * FROM village_meta WHERE village = ?').bind(village).first();
  }
  return {
    village,
    hallStage: Number(row?.hall_stage) || 0,
    endingDay: Number(row?.ending_day) || 0,
    jars: Number(row?.jars) || 0,
  };
}

export async function maxStamina(env, village) {
  try {
    const m = await villageMeta(env, village);
    return maxStaminaFor(m.hallStage);
  } catch {
    return maxStaminaFor(0);
  }
}

async function invQty(env, player, item) {
  const r = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(player, item).first();
  return r ? Number(r.qty) || 0 : 0;
}

function addItemStmt(env, player, item, qty) {
  return env.DB.prepare(
    'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
  ).bind(player, item, qty);
}

export function recordCollectionStmt(env, player, item, qty, day) {
  return env.DB.prepare(
    'INSERT INTO collection (player, item, first_day, count) VALUES (?,?,?,?) ' +
    'ON CONFLICT(player,item) DO UPDATE SET count = count + excluded.count'
  ).bind(player, item, day, qty);
}

const ok = (data) => ({ ok: true, ...data });
/** 받침에 맞춰 조사를 붙입니다 (나뭇가지가 · 돌멩이가 · 감자가 · 은어가 / 순무가). */
function josa(word, withFinal, without) {
  const w = String(word);
  const ch = w.charCodeAt(w.length - 1);
  if (ch < 0xac00 || ch > 0xd7a3) return w + withFinal;
  return w + ((ch - 0xac00) % 28 ? withFinal : without);
}
const no = (error, message, status = 400) => ({ ok: false, error, message, status });

// ── 경합 안전 도우미 (PR #2 의 원자적 동작 원칙을 v17 생활 동작에도 적용) ──
// 확인→쓰기 사이에 다른 창·친구의 요청이 끼어들어도 재고·동화가 음수가 되거나 보상이 두 번
// 지급되지 않도록, 먼저 "자리를 잡는" 조건부 UPDATE 를 하고(변경 0이면 실패) 뒤따르는 차감이
// 실패하면 잡은 자리를 되돌립니다.
const changed = (r) => Number((r && r.meta && (r.meta.changes ?? r.meta.rows_written)) || 0);
const HAS_ITEM = 'COALESCE((SELECT qty FROM inventory WHERE player = ? AND item = ?), 0) >= ?';
const COINS_OK = '(SELECT coins FROM players WHERE id = ?) >= ?';
const takeItemStmt = (env, player, item, qty) =>
  env.DB.prepare('UPDATE inventory SET qty = qty - ? WHERE player = ? AND item = ? AND qty >= ?').bind(qty, player, item, qty);
const takeCoinsStmt = (env, player, coins) =>
  env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ?').bind(coins, player, coins);

// ── 상태 묶음 (buildState 에 붙습니다) ──────────────────
export async function lifeState(env, me, day) {
  const meta = await villageMeta(env, me.village);
  const [fr, req, fishRow, coll, jarRows, hallRows, logRows] = await Promise.all([
    env.DB.prepare('SELECT villager, points, talked_day, gifted_day, rewards FROM friendship WHERE player = ?').bind(me.id).all(),
    ensureRequests(env, me.village, day, meta.hallStage),
    env.DB.prepare('SELECT caught, pending FROM fishing WHERE player = ? AND day = ?').bind(me.id, day).first(),
    env.DB.prepare('SELECT item, first_day, count FROM collection WHERE player = ?').bind(me.id).all(),
    env.DB.prepare('SELECT slot, owner, item, ready_day FROM jars WHERE village = ?').bind(me.village).all(),
    env.DB.prepare('SELECT stage, item, have FROM hall_progress WHERE village = ?').bind(me.village).all(),
    env.DB.prepare('SELECT player, item, SUM(qty) AS qty FROM hall_log WHERE village = ? GROUP BY player, item').bind(me.village).all(),
  ]);
  const friends = {};
  for (const id of VILLAGERS_IDS) friends[id] = { points: 0, hearts: 0, talked: false, gifted: false };
  for (const r of fr.results || []) {
    if (!friends[r.villager]) continue;
    friends[r.villager] = {
      points: Number(r.points) || 0,
      hearts: heartsOf(r.points),
      talked: Number(r.talked_day) === day,
      gifted: Number(r.gifted_day) === day,
    };
  }
  const jarsBySlot = new Map((jarRows.results || []).map((j) => [Number(j.slot), j]));
  const jars = [];
  for (let s = 0; s < meta.jars; s++) {
    const j = jarsBySlot.get(s);
    jars.push({
      slot: s,
      owner: j?.owner || null,
      item: j?.item || null,
      ready: !!(j && j.item && day >= Number(j.ready_day)),
      mine: !!(j && j.owner === me.id),
    });
  }
  const hall = hallSummary(meta, hallRows.results || []);
  hall.ledger = (logRows.results || []).map((r) => ({ player: r.player, item: r.item, qty: Number(r.qty) || 0 }));
  return {
    maxStamina: maxStaminaFor(meta.hallStage),
    friends,
    requests: req,
    fishing: {
      caught: Number(fishRow?.caught) || 0,
      cap: fishCap(day),
      legend: meta.hallStage >= 4 || (friends.momo?.hearts || 0) >= 4,
    },
    collection: Object.fromEntries((coll.results || []).map((c) => [c.item, { first: Number(c.first_day), count: Number(c.count) }])),
    jars: {
      unlocked: meta.hallStage >= 3,
      count: meta.jars,
      max: JARS.max,
      nextPrice: meta.jars < JARS.max ? JARS.prices[meta.jars] : null,
      slots: jars,
    },
    hall,
  };
}

function hallSummary(meta, rows) {
  const stage = meta.hallStage;
  const next = HALL_STAGES[stage] || null;
  const need = [];
  if (next) {
    for (const [item, qty] of Object.entries(next.needs)) {
      const r = rows.find((x) => Number(x.stage) === next.stage && x.item === item);
      need.push({ item, qty, have: Math.min(qty, Number(r?.have) || 0) });
    }
  }
  return {
    stage,
    done: stage >= HALL_STAGES.length,
    next: next ? { stage: next.stage, name: next.name, effect: next.effect } : null,
    need,
    endingDay: meta.endingDay,
  };
}

// ── 의뢰 게시판 ────────────────────────────────────────
async function ensureRequests(env, village, day, hallStage) {
  let rows = await env.DB.prepare('SELECT * FROM requests WHERE village = ? AND day = ? ORDER BY slot').bind(village, day).all();
  const want = makeRequests(village, day, hallStage);
  if ((rows.results || []).length < want.length) {
    await env.DB.batch(want.map((r) =>
      env.DB.prepare('INSERT OR IGNORE INTO requests (village, day, slot, npc, item, qty, reward, line, done_by) VALUES (?,?,?,?,?,?,?,?,NULL)')
        .bind(village, day, r.slot, r.npc, r.item, r.qty, r.reward, r.line)
    ));
    rows = await env.DB.prepare('SELECT * FROM requests WHERE village = ? AND day = ? ORDER BY slot').bind(village, day).all();
  }
  return (rows.results || []).map((r) => ({
    slot: Number(r.slot), npc: r.npc, item: r.item, qty: Number(r.qty), reward: Number(r.reward),
    line: Number(r.line) || 0, done: !!r.done_by, doneBy: r.done_by || null,
  }));
}

async function deliverRequest(env, me, day, p) {
  const slot = Math.floor(Number(p.slot));
  const r = await env.DB.prepare('SELECT * FROM requests WHERE village = ? AND day = ? AND slot = ?').bind(me.village, day, slot).first();
  if (!r) return no('no_request', '그런 의뢰는 없어요.');
  if (r.done_by) return no('done', '이미 끝난 의뢰예요.');
  const have = await invQty(env, me.id, r.item);
  if (have < r.qty) return no('no_item', `${josa(ITEMS[r.item]?.name || r.item, '이', '가')} ${r.qty - have}개 모자라요.`);
  // 한 batch(트랜잭션) 안에서: ① 의뢰가 열려 있고 재고가 충분할 때만 임시 표시로 의뢰를 잡고
  // ② 그 표시가 있을 때만 보상 ③ 재고 차감 ④ 표시를 내 아이디로 바꿉니다.
  // 같은 사람이 연타해도 두 번째 batch 는 ①에서 멈추고 ②~④도 아무것도 바꾸지 않습니다.
  const mark = '#' + me.id;
  const ob = [me.village, day, slot];
  const MINE = 'EXISTS (SELECT 1 FROM requests WHERE village = ? AND day = ? AND slot = ? AND done_by = ?)';
  const res = await env.DB.batch([
    env.DB.prepare(`UPDATE requests SET done_by = ? WHERE village = ? AND day = ? AND slot = ? AND done_by IS NULL AND ${HAS_ITEM}`)
      .bind(mark, ...ob, me.id, r.item, r.qty),
    env.DB.prepare(`UPDATE players SET coins = coins + ? WHERE id = ? AND ${MINE}`).bind(r.reward, me.id, ...ob, mark),
    env.DB.prepare(`UPDATE inventory SET qty = qty - ? WHERE player = ? AND item = ? AND qty >= ? AND ${MINE}`)
      .bind(r.qty, me.id, r.item, r.qty, ...ob, mark),
    env.DB.prepare('UPDATE requests SET done_by = ? WHERE village = ? AND day = ? AND slot = ? AND done_by = ?').bind(me.id, ...ob, mark),
  ]);
  if (!changed(res[0])) {
    const again = await env.DB.prepare('SELECT done_by FROM requests WHERE village = ? AND day = ? AND slot = ?').bind(...ob).first();
    if (again && again.done_by) return no('done', '방금 친구가 먼저 끝냈어요.');
    return no('no_item', '가방에 그게 모자라요.');
  }
  const heart = await addFriendship(env, me, r.npc, FRIENDSHIP.request, day);
  return ok({ delivered: { slot, npc: r.npc, item: r.item, qty: r.qty, reward: r.reward }, heart });
}

// ── 호감도 ────────────────────────────────────────────
async function friendRow(env, player, villager) {
  await env.DB.prepare('INSERT OR IGNORE INTO friendship (player, villager, points, talked_day, gifted_day, rewards) VALUES (?,?,0,0,0,0)')
    .bind(player, villager).run();
  return env.DB.prepare('SELECT * FROM friendship WHERE player = ? AND villager = ?').bind(player, villager).first();
}

/** 점수를 원자적으로 더하고(points = points + n), 새로 닿은 하트 보상을 한 번만 지급합니다. */
async function addFriendship(env, me, villager, amount, day) {
  const prevRow = await friendRow(env, me.id, villager);
  const cap = FRIENDSHIP.perHeart * FRIENDSHIP.maxHearts;
  const row = await env.DB.prepare(
    'UPDATE friendship SET points = MIN(?, points + ?) WHERE player = ? AND villager = ? RETURNING points'
  ).bind(cap, Math.max(0, amount), me.id, villager).first();
  const after = Number(row?.points) || 0;
  // 화면 표시용 '전' 값 — 상한(100)에 닿아도 실제로 오른 만큼만 보여 줍니다.
  const before = Math.min(after, Math.max(Number(prevRow?.points) || 0, after - Math.max(0, amount)));
  const hearts = heartsOf(after);
  const rewards = [];
  for (const rw of HEART_REWARDS[villager] || []) {
    if (hearts < rw.hearts) continue;
    // 보상 비트를 먼저 "잡은" 요청만 지급합니다(동시에 두 번 닿아도 한 번).
    const claim = await env.DB.prepare('UPDATE friendship SET rewards = rewards | ? WHERE player = ? AND villager = ? AND (rewards & ?) = 0')
      .bind(rw.bit, me.id, villager, rw.bit).run();
    if (!changed(claim)) continue;
    const give = [];
    for (const [item, qty] of Object.entries(rw.items || {})) give.push(addItemStmt(env, me.id, item, qty));
    if (rw.coins) give.push(env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(rw.coins, me.id));
    if (give.length) await env.DB.batch(give);
    rewards.push({ hearts: rw.hearts, text: rw.text });
  }
  return { villager, points: after, gained: after - before, hearts, heartUp: hearts > heartsOf(before), rewards };
}

async function talk(env, me, day, p) {
  const villager = String(p.npc || '');
  if (!VILLAGER_LIFE[villager]) return no('no_npc', '그런 주민은 없어요.');
  await friendRow(env, me.id, villager);
  // 오늘 첫 대화만 점수를 줍니다 — talked_day 를 먼저 잡습니다.
  const claim = await env.DB.prepare('UPDATE friendship SET talked_day = ? WHERE player = ? AND villager = ? AND talked_day != ?')
    .bind(day, me.id, villager, day).run();
  if (!changed(claim)) {
    const row = await env.DB.prepare('SELECT points FROM friendship WHERE player = ? AND villager = ?').bind(me.id, villager).first();
    return ok({ heart: { villager, points: Number(row?.points) || 0, gained: 0, hearts: heartsOf(row?.points), heartUp: false, rewards: [] } });
  }
  const heart = await addFriendship(env, me, villager, FRIENDSHIP.talk, day);
  return ok({ heart });
}

async function gift(env, me, day, p) {
  const villager = String(p.npc || '');
  const item = String(p.item || '');
  if (!VILLAGER_LIFE[villager]) return no('no_npc', '그런 주민은 없어요.');
  if (!ITEMS[item] || ITEMS[item].seed) return no('bad_item', '그건 선물하기 어려워요.');
  const row = await friendRow(env, me.id, villager);
  if (Number(row.gifted_day) === day) return no('gifted', '오늘은 이미 선물을 줬어요. 내일 또 와요.');
  if ((await invQty(env, me.id, item)) < 1) return no('no_item', '가방에 그게 없어요.');
  // ① 오늘 선물 자리 잡기(재고가 있을 때만) ② 재고 1 차감 — ②가 실패하면 ①을 되돌립니다.
  const prev = Number(row.gifted_day) || 0;
  const claim = await env.DB.prepare(
    `UPDATE friendship SET gifted_day = ? WHERE player = ? AND villager = ? AND gifted_day != ? AND ${HAS_ITEM}`
  ).bind(day, me.id, villager, day, me.id, item, 1).run();
  if (!changed(claim)) return no('gifted', '오늘은 이미 선물을 줬어요. 내일 또 와요.');
  const took = await takeItemStmt(env, me.id, item, 1).run();
  if (!changed(took)) {
    await env.DB.prepare('UPDATE friendship SET gifted_day = ? WHERE player = ? AND villager = ? AND gifted_day = ?')
      .bind(prev, me.id, villager, day).run();
    return no('no_item', '가방에 그게 없어요.');
  }
  const taste = giftTaste(villager, item);
  const heart = await addFriendship(env, me, villager, FRIENDSHIP.gift[taste], day);
  return ok({ gift: { villager, item, taste, reply: VILLAGER_LIFE[villager].giftReplies[taste] }, heart });
}

// ── 낚시 ──────────────────────────────────────────────
async function fishRow(env, player, day) {
  await env.DB.prepare('INSERT OR IGNORE INTO fishing (player, day, caught, pending, cast_at) VALUES (?,?,0,NULL,0)').bind(player, day).run();
  return env.DB.prepare('SELECT * FROM fishing WHERE player = ? AND day = ?').bind(player, day).first();
}

async function fishCast(env, me, day, p, minute) {
  const row = await fishRow(env, me.id, day);
  const cap = fishCap(day);
  if (Number(row.caught) >= cap) return no('fish_cap', `오늘은 ${cap}마리까지예요. 물고기도 쉬어야죠. 내일 또 와요.`);
  const meta = await villageMeta(env, me.village);
  const momo = await env.DB.prepare('SELECT points FROM friendship WHERE player = ? AND villager = ?').bind(me.id, 'momo').first();
  const legendOk = meta.hallStage >= 4 || heartsOf(momo?.points) >= 4;
  const fish = pickFish(minute, Math.random, legendOk);
  await env.DB.prepare('UPDATE fishing SET pending = ?, cast_at = ? WHERE player = ? AND day = ?')
    .bind(fish, Date.now(), me.id, day).run();
  const tier = FISH[fish].tier;
  // 클라이언트에는 어떤 물고기인지 숨기고 난이도만 알려 줍니다(잡은 뒤에 공개).
  return ok({ cast: { tier, ...FISH_TIERS[tier], weight: undefined } });
}

async function fishReel(env, me, day, p) {
  const row = await fishRow(env, me.id, day);
  if (!row.pending) return no('no_cast', '찌를 먼저 던져요.');
  const elapsed = Date.now() - Number(row.cast_at || 0);
  const fish = row.pending;
  // 던져 둔 찌를 먼저 거둬들인 요청만 결과를 받습니다(같은 찌로 두 번 낚이지 않게).
  const claim = await env.DB.prepare('UPDATE fishing SET pending = NULL WHERE player = ? AND day = ? AND pending = ? AND cast_at = ?')
    .bind(me.id, day, fish, Number(row.cast_at || 0)).run();
  if (!changed(claim)) return no('no_cast', '찌를 먼저 던져요.');
  if (!p.success) return ok({ fish: { caught: false, tier: FISH[fish]?.tier } });
  if (elapsed < FISHING.minReelMs || elapsed > FISHING.maxReelMs) return no('too_fast', '물고기가 놓쳐 버렸어요.');
  const coll = await env.DB.prepare('SELECT count FROM collection WHERE player = ? AND item = ?').bind(me.id, fish).first();
  const treasure = Math.random() < FISHING.treasure ? 50 + Math.floor(Math.random() * 11) * 10 : 0;
  const stmts = [
    env.DB.prepare('UPDATE fishing SET caught = caught + 1 WHERE player = ? AND day = ?').bind(me.id, day),
    addItemStmt(env, me.id, fish, 1),
    recordCollectionStmt(env, me.id, fish, 1, day),
  ];
  if (treasure) stmts.push(env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(treasure, me.id));
  await env.DB.batch(stmts);
  const f = FISH[fish];
  return ok({ fish: { caught: true, id: fish, name: f.name, desc: f.desc, tier: f.tier, price: f.price, isNew: !coll, treasure } });
}

// ── 절임통 ────────────────────────────────────────────
async function buyJar(env, me) {
  const meta = await villageMeta(env, me.village);
  if (meta.hallStage < 3) return no('locked', '회관 3단계(공동 주방)를 고치면 살 수 있어요.');
  if (meta.jars >= JARS.max) return no('max', '절임통 자리가 꽉 찼어요.');
  const price = JARS.prices[meta.jars];
  // 한 batch(트랜잭션) 안에서: ① 자리 수가 그대로이고 동화가 충분할 때만 자리 +1 (이번 요청만의 표시값을 updated 에 남김)
  // ② 그 표시가 있을 때만 동화 차감 ③ 통 칸 만들기. 실패해도 되돌릴 것이 없습니다(Gemini 더블체크 반영).
  const nonce = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  const OURS = 'EXISTS (SELECT 1 FROM village_meta WHERE village = ? AND updated = ?)';
  const res = await env.DB.batch([
    env.DB.prepare(`UPDATE village_meta SET jars = jars + 1, updated = ? WHERE village = ? AND jars = ? AND ${COINS_OK}`)
      .bind(nonce, me.village, meta.jars, me.id, price),
    env.DB.prepare(`UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ? AND ${OURS}`).bind(price, me.id, price, me.village, nonce),
    env.DB.prepare(`INSERT OR IGNORE INTO jars (village, slot, owner, item, ready_day) SELECT ?, ?, NULL, NULL, 0 WHERE ${OURS}`)
      .bind(me.village, meta.jars, me.village, nonce),
  ]);
  if (!changed(res[0])) {
    const fresh = await env.DB.prepare('SELECT coins FROM players WHERE id = ?').bind(me.id).first();
    const coins = Number(fresh?.coins) || 0;
    if (coins < price) return no('not_enough_coins', `동화가 ${price - coins} 부족해요.`);
    return no('busy', '잠시 후 다시 해 주세요.');
  }
  return ok({ jar: { slot: meta.jars, price } });
}

async function jarPut(env, me, day, p) {
  const slot = Math.floor(Number(p.slot));
  const item = String(p.item || '');
  if (!CROPS[item]) return no('bad_item', '절임통에는 작물만 넣을 수 있어요.');
  const meta = await villageMeta(env, me.village);
  if (!(slot >= 0 && slot < meta.jars)) return no('no_jar', '그 자리엔 절임통이 없어요.');
  await env.DB.prepare('INSERT OR IGNORE INTO jars (village, slot, owner, item, ready_day) VALUES (?,?,NULL,NULL,0)').bind(me.village, slot).run();
  const j = await env.DB.prepare('SELECT * FROM jars WHERE village = ? AND slot = ?').bind(me.village, slot).first();
  if (j.item) return no('busy', '이미 무언가 익고 있어요.');
  if ((await invQty(env, me.id, item)) < 1) return no('no_item', '가방에 그 작물이 없어요.');
  // ① 빈 통이고 작물이 있을 때만 통 잡기 ② 작물 1 차감 — ②가 실패하면 ①을 되돌립니다.
  const upd = await env.DB.prepare(`UPDATE jars SET owner = ?, item = ?, ready_day = ? WHERE village = ? AND slot = ? AND item IS NULL AND ${HAS_ITEM}`)
    .bind(me.id, item, day + 1, me.village, slot, me.id, item, 1).run();
  if (!changed(upd)) return no('busy', '방금 친구가 먼저 넣었어요.');
  const took = await takeItemStmt(env, me.id, item, 1).run();
  if (!changed(took)) {
    await env.DB.prepare('UPDATE jars SET owner = NULL, item = NULL, ready_day = 0 WHERE village = ? AND slot = ? AND owner = ? AND item = ?')
      .bind(me.village, slot, me.id, item).run();
    return no('no_item', '가방에 그 작물이 없어요.');
  }
  return ok({ jarPut: { slot, item, pickle: 'pickle-' + item } });
}

async function jarTake(env, me, day, p) {
  const slot = Math.floor(Number(p.slot));
  const j = await env.DB.prepare('SELECT * FROM jars WHERE village = ? AND slot = ?').bind(me.village, slot).first();
  if (!j || !j.item) return no('empty', '비어 있는 절임통이에요.');
  if (j.owner !== me.id) return no('not_mine', '친구가 담근 절임이에요. 친구가 꺼내게 둬요.');
  if (day < Number(j.ready_day)) return no('not_ready', '하룻밤 자고 나면 익어요.');
  const upd = await env.DB.prepare('UPDATE jars SET owner = NULL, item = NULL, ready_day = 0 WHERE village = ? AND slot = ? AND item = ?')
    .bind(me.village, slot, j.item).run();
  if (!((upd.meta && upd.meta.changes) || 0)) return no('empty', '비어 있는 절임통이에요.');
  const pickle = 'pickle-' + j.item;
  await env.DB.batch([addItemStmt(env, me.id, pickle, 1), recordCollectionStmt(env, me.id, pickle, 1, day)]);
  return ok({ jarTake: { slot, item: pickle, name: PICKLES[pickle].name } });
}

// ── 마을 회관 ─────────────────────────────────────────
async function donate(env, me, day, p) {
  const meta = await villageMeta(env, me.village);
  const def = HALL_STAGES[meta.hallStage];
  if (!def) return no('done', '회관은 이미 다 고쳤어요.');
  const item = String(p.item || '');
  const want = def.needs[item];
  if (!want) return no('not_needed', '지금 단계엔 필요 없는 거예요.');
  const cur = await env.DB.prepare('SELECT have FROM hall_progress WHERE village = ? AND stage = ? AND item = ?')
    .bind(me.village, def.stage, item).first();
  const have = Number(cur?.have) || 0;
  const remaining = want - have;
  if (remaining <= 0) return no('full', '그건 이미 다 모였어요.');
  const fresh = item === 'coins' ? await env.DB.prepare('SELECT coins FROM players WHERE id = ?').bind(me.id).first() : null;
  const owned = item === 'coins' ? Number(fresh?.coins) || 0 : await invQty(env, me.id, item);
  const asked = Math.max(1, Math.floor(Number(p.qty) || remaining));
  const qty = Math.min(remaining, owned, asked);
  if (qty <= 0) return no('no_item', item === 'coins' ? '동화가 없어요.' : '가방에 그게 없어요.');
  // ① 내 재료·동화를 먼저 차감(가진 만큼만) ② 회관이 아직 이 단계이고 넘치지 않을 때만 진행도에 더하기
  // — ②가 실패하면 ①을 돌려줍니다. 순서상 회관에는 실제로 낸 것만 쌓이고, 돌려줄 땐 내 가방으로만 돌아갑니다.
  const took = await (item === 'coins' ? takeCoinsStmt(env, me.id, qty) : takeItemStmt(env, me.id, item, qty)).run();
  if (!changed(took)) return no('no_item', item === 'coins' ? '동화가 모자라요.' : '가방에 그게 모자라요.');
  await env.DB.prepare('INSERT OR IGNORE INTO hall_progress (village, stage, item, have) VALUES (?,?,?,0)')
    .bind(me.village, def.stage, item).run();
  const claim = await env.DB.prepare(
    'UPDATE hall_progress SET have = have + ? WHERE village = ? AND stage = ? AND item = ? AND have + ? <= ? ' +
    'AND EXISTS (SELECT 1 FROM village_meta WHERE village = ? AND hall_stage = ?)'
  ).bind(qty, me.village, def.stage, item, qty, want, me.village, meta.hallStage).run();
  if (!changed(claim)) {
    await (item === 'coins'
      ? env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(qty, me.id)
      : addItemStmt(env, me.id, item, qty)).run();
    return no('busy', '방금 친구도 함께 냈어요. 다시 확인해 주세요.');
  }
  await env.DB.prepare('INSERT INTO hall_log (village, player, stage, item, qty, day, ts) VALUES (?,?,?,?,?,?,?)')
    .bind(me.village, me.id, def.stage, item, qty, day, Date.now()).run();
  // 단계 완성 검사
  const rows = await env.DB.prepare('SELECT item, have FROM hall_progress WHERE village = ? AND stage = ?').bind(me.village, def.stage).all();
  const got = Object.fromEntries((rows.results || []).map((r) => [r.item, Number(r.have) || 0]));
  const complete = Object.entries(def.needs).every(([k, q]) => (got[k] || 0) >= q);
  let finished = null;
  if (complete) {
    const upd = await env.DB.prepare('UPDATE village_meta SET hall_stage = ?, ending_day = CASE WHEN ? >= 5 THEN ? ELSE ending_day END, updated = ? WHERE village = ? AND hall_stage = ?')
      .bind(def.stage, def.stage, day, Date.now(), me.village, meta.hallStage).run();
    if ((upd.meta && upd.meta.changes) || 0) {
      finished = { stage: def.stage, name: def.name, unlockText: def.unlockText, effect: def.effect, ending: def.stage >= HALL_STAGES.length };
      if (def.stage === 1) {
        // 최대 기력이 늘었으니 지금 기력도 그만큼 채워 줍니다(두 사람 모두).
        await env.DB.prepare('UPDATE players SET stamina = MIN(?, stamina + 20) WHERE village = ?').bind(maxStaminaFor(1), me.village).run();
      }
    }
  }
  return ok({ donated: { item, qty, stage: def.stage }, finished });
}

// ── 동작 분기 ─────────────────────────────────────────
export const LIFE_ACTIONS = new Set(['talk', 'gift', 'request', 'fishCast', 'fishReel', 'buyJar', 'jarPut', 'jarTake', 'donate']);

/** @returns {Promise<{ok:boolean, status?:number}>} */
export async function lifeAction(env, me, type, p, ctx) {
  const day = ctx.day;
  switch (type) {
    case 'talk': return talk(env, me, day, p);
    case 'gift': return gift(env, me, day, p);
    case 'request': return deliverRequest(env, me, day, p);
    case 'fishCast': return fishCast(env, me, day, p, await ctx.minute());
    case 'fishReel': return fishReel(env, me, day, p);
    case 'buyJar': return buyJar(env, me);
    case 'jarPut': return jarPut(env, me, day, p);
    case 'jarTake': return jarTake(env, me, day, p);
    case 'donate': return donate(env, me, day, p);
    default: return no('unknown_action', '없는 동작이에요.');
  }
}
