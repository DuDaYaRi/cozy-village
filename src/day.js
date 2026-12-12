// 포근한 마을 v6 — 하루 마감(출하 정산 · 작물 성장 · 기력 회복)
import { CROPS, inFarm, respawnPlan } from './world.js';
import { maxStamina } from './life.js';
import { weatherOf } from '../public/js/weather.js';

export async function ensureVillage(env, village) {
  let row = await env.DB.prepare('SELECT code, day FROM villages WHERE code = ?').bind(village).first();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO villages (code, day, created_at) VALUES (?, 1, ?)')
      .bind(village, Date.now()).run();
    row = await env.DB.prepare('SELECT code, day FROM villages WHERE code = ?').bind(village).first();
  }
  return row;
}

const changes = (r) => Number((r && r.meta && (r.meta.changes ?? r.meta.rows_written)) || 0);

/**
 * v20 2단계 — 하루가 바뀔 때 농장에 잡초·가지·돌·묘목·산딸기 덤불을 다시 뿌립니다.
 * advanceDay 가 성공한 뒤에만 부르므로 하루 한 번이고, INSERT OR IGNORE + "아직 그날인가" 조건이라
 * 다시 불려도 두 번 들어가지 않습니다. 밭이나 누가 서 있는 칸에는 생기지 않습니다.
 */
export async function respawnDaily(env, village, day) {
  const [obs, plots, here] = await Promise.all([
    env.DB.prepare('SELECT gx, gy FROM obstacles WHERE village = ?').bind(village).all(),
    env.DB.prepare('SELECT gx, gy FROM plots WHERE village = ?').bind(village).all(),
    env.DB.prepare('SELECT x, y FROM players WHERE village = ?').bind(village).all(),
  ]);
  const taken = new Set();
  for (const r of [...(obs.results || []), ...(plots.results || [])]) taken.add(r.gx + ',' + r.gy);
  // 서 있는 사람 발밑 3×3 은 비워 둡니다(날이 바뀌는 순간 갇히지 않게).
  for (const p of here.results || []) {
    const px = Math.floor(Number(p.x) / 16), py = Math.floor((Number(p.y) - 2) / 16);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) taken.add((px + dx) + ',' + (py + dy));
  }
  const farmCount = (obs.results || []).filter((r) => inFarm(r.gx, r.gy)).length;
  const plan = respawnPlan(village, day, taken, farmCount);
  if (!plan.length) return 0;
  await env.DB.batch(plan.map((o) => env.DB.prepare(
    'INSERT OR IGNORE INTO obstacles (village, gx, gy, kind) SELECT ?, ?, ?, ? ' +
    'WHERE NOT EXISTS (SELECT 1 FROM plots WHERE village = ? AND gx = ? AND gy = ?) ' +
    'AND EXISTS (SELECT 1 FROM villages WHERE code = ? AND day = ?)'
  ).bind(village, o.gx, o.gy, o.kind, village, o.gx, o.gy, village, day)));
  return plan.length;
}

/**
 * 하루를 넘깁니다. 출하 상자에 넣은 물건을 정산해 각자 지갑에 넣고,
 * 물을 준 밭의 작물을 하루 자라게 한 뒤 날짜를 +1 합니다.
 *
 * 모든 쓰기를 D1 batch 한 번(트랜잭션)으로 묶고, 각 문장에 "마을이 아직 그날인가" 조건을 겁니다.
 * 날짜 갱신은 맨 끝에 둡니다. 그래서 같은 날에 두 번 불려도(잠자기 + 26시 자동 마감 등)
 * 두 번째 호출은 아무것도 바꾸지 못하고, 중간에 실패해도 반쯤 처리된 하루가 남지 않습니다.
 */
export async function advanceDay(env, village, expectedDay, opts = {}) {
  const row = await ensureVillage(env, village);
  const day = row.day;
  if (expectedDay && Number(expectedDay) !== day) return { ok: false, already: true, day };
  const next = day + 1;
  // v21 — 다음 날이 비면 밭 전체에 물이 듭니다. 아래 성장 UPDATE 가 '오늘 물을 준 밭'을 보고 자라게 한
  // 뒤에 watered_day 를 새 날로 바꿔 두면, 다음 날 물을 주지 않아도 한 번 더 자랍니다(자동 물주기).
  const rainNext = weatherOf(village, next) === 'rain';

  // 정산할 출하 — 그날 이전에 남은 것까지 함께 (경합으로 남은 행이 묻히지 않게)
  const ship = await env.DB.prepare(
    'SELECT id, player, item, qty, price FROM shipments WHERE village = ? AND day <= ?'
  ).bind(village, day).all();
  const perPlayer = {};
  let maxId = 0;
  for (const r of ship.results) {
    maxId = Math.max(maxId, r.id);
    const p = perPlayer[r.player] || (perPlayer[r.player] = { total: 0, byItem: {} });
    const it = p.byItem[r.item] || (p.byItem[r.item] = { item: r.item, qty: 0, coins: 0 });
    it.qty += r.qty;
    it.coins += r.qty * r.price;
    p.total += r.qty * r.price;
  }

  const ON_DAY = 'EXISTS (SELECT 1 FROM villages WHERE code = ? AND day = ?)';
  const g = [village, day];
  const stmts = [];
  // 1) 출하 정산 — 넣은 사람 지갑으로
  for (const [player, p] of Object.entries(perPlayer)) {
    stmts.push(
      env.DB.prepare(`UPDATE players SET coins = coins + ? WHERE id = ? AND ${ON_DAY}`).bind(p.total, player, ...g),
      env.DB.prepare(
        `INSERT INTO shipment_reports (player, day, total, detail) SELECT ?, ?, ?, ? WHERE ${ON_DAY} ` +
        'ON CONFLICT(player, day) DO UPDATE SET total = excluded.total, detail = excluded.detail'
      ).bind(player, day, p.total, JSON.stringify(Object.values(p.byItem)), ...g),
    );
  }
  if (maxId) {
    stmts.push(env.DB.prepare(`DELETE FROM shipments WHERE village = ? AND id <= ? AND day <= ? AND ${ON_DAY}`).bind(village, maxId, day, ...g));
  }
  // 2) 작물 성장 — 오늘 물을 준 밭만 하루 자라고, 모든 밭의 물기는 마릅니다.
  stmts.push(env.DB.prepare(
    'UPDATE plots SET growth = growth + CASE WHEN item IS NOT NULL AND watered_day = ? THEN 1 ELSE 0 END, watered_day = 0 ' +
    `WHERE village = ? AND ${ON_DAY}`
  ).bind(day, village, ...g));
  // 2-1) 비 오는 날 자동 물주기 — 성장 판정이 끝난 뒤에 새 날짜로 표시합니다(순서를 바꾸면 하루 더 자랍니다).
  if (rainNext) {
    stmts.push(env.DB.prepare(
      `UPDATE plots SET watered_day = ? WHERE village = ? AND item IS NOT NULL AND ${ON_DAY}`
    ).bind(next, village, ...g));
  }
  // 3) 기력 회복 (잠들지 못하고 날이 바뀐 경우엔 조금 덜)
  // v17: 회관 1단계를 고치면 최대 기력이 늘어납니다(0006 전이면 기본 100).
  const cap = await maxStamina(env, village);
  const restore = opts.passOut ? Math.round(cap * 0.6) : cap;
  stmts.push(env.DB.prepare(`UPDATE players SET stamina = ? WHERE village = ? AND ${ON_DAY}`).bind(restore, village, ...g));
  // 4) 잠자기 표시 지우기
  stmts.push(env.DB.prepare(`DELETE FROM sleeps WHERE village = ? AND ${ON_DAY}`).bind(village, ...g));
  // 5) 마지막으로 날짜 +1 — 이게 바뀌지 않았다면 다른 호출이 먼저 넘긴 것
  stmts.push(env.DB.prepare('UPDATE villages SET day = ? WHERE code = ? AND day = ?').bind(next, village, day));

  const res = await env.DB.batch(stmts);
  if (!changes(res[res.length - 1])) return { ok: false, already: true, day };

  // v20 2단계 — 새 날의 자원 재생. 실패해도 날짜는 이미 넘어갔으므로 게임을 막지 않고 기록만 남깁니다.
  let respawned = 0;
  try {
    respawned = await respawnDaily(env, village, next);
    await env.DB.prepare('DELETE FROM rests WHERE village = ? AND day < ?').bind(village, next).run();
  } catch (err) {
    console.warn('[v20] 자원 재생/휴식 정리 실패', err && err.message);
  }

  const reports = Object.fromEntries(Object.entries(perPlayer).map(([pl, p]) => [pl, { total: p.total, items: Object.values(p.byItem) }]));
  return { ok: true, day: next, from: day, reports, respawned, weather: weatherOf(village, next) };
}

/** shipment_reports 행 하나를 아침 정산 화면용 { day, total, items } 로 바꿉니다. */
export function parseReport(r) {
  if (!r) return null;
  let items = [];
  try {
    items = JSON.parse(r.detail || '[]');
  } catch {
    items = [];
  }
  return { day: r.day, total: r.total, items };
}

export function cropReady(plot) {
  const c = plot.item ? CROPS[plot.item] : null;
  return !!c && plot.growth >= c.growDays;
}
