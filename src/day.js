// 포근한 마을 v6 — 하루 마감(출하 정산 · 작물 성장 · 기력 회복)
import { CROPS, CLOCK } from './world.js';
import { maxStamina } from './life.js';

export async function ensureVillage(env, village) {
  let row = await env.DB.prepare('SELECT code, day FROM villages WHERE code = ?').bind(village).first();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO villages (code, day, created_at) VALUES (?, 1, ?)')
      .bind(village, Date.now()).run();
    row = await env.DB.prepare('SELECT code, day FROM villages WHERE code = ?').bind(village).first();
  }
  return row;
}

/**
 * 하루를 넘깁니다. 출하 상자에 넣은 물건을 정산해 각자 지갑에 넣고,
 * 물을 준 밭의 작물을 하루 자라게 한 뒤 날짜를 +1 합니다.
 * 같은 날에 두 번 불려도 두 번 넘어가지 않습니다.
 */
export async function advanceDay(env, village, expectedDay, opts = {}) {
  const row = await ensureVillage(env, village);
  const day = row.day;
  if (expectedDay && Number(expectedDay) !== day) return { ok: false, already: true, day };

  const next = day + 1;
  const upd = await env.DB.prepare('UPDATE villages SET day = ? WHERE code = ? AND day = ?')
    .bind(next, village, day).run();
  const changed = (upd.meta && (upd.meta.changes ?? upd.meta.rows_written)) || 0;
  if (!changed) return { ok: false, already: true, day };

  // 1) 출하 정산 — 넣은 사람 지갑으로
  const ship = await env.DB.prepare(
    'SELECT player, item, SUM(qty) AS qty, SUM(qty * price) AS total FROM shipments WHERE village = ? AND day = ? GROUP BY player, item'
  ).bind(village, day).all();
  const perPlayer = {};
  for (const r of ship.results) {
    const p = perPlayer[r.player] || (perPlayer[r.player] = { total: 0, items: [] });
    p.total += r.total;
    p.items.push({ item: r.item, qty: r.qty, coins: r.total });
  }
  for (const [player, p] of Object.entries(perPlayer)) {
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(p.total, player),
      env.DB.prepare(
        'INSERT INTO shipment_reports (player, day, total, detail) VALUES (?,?,?,?) ' +
        'ON CONFLICT(player,day) DO UPDATE SET total = excluded.total, detail = excluded.detail'
      ).bind(player, day, p.total, JSON.stringify(p.items)),
    ]);
  }
  await env.DB.prepare('DELETE FROM shipments WHERE village = ?').bind(village).run();

  // 2) 작물 성장 — 오늘 물을 준 밭만 하루 자랍니다.
  await env.DB.prepare(
    'UPDATE plots SET growth = growth + CASE WHEN watered_day = ? THEN 1 ELSE 0 END, watered_day = 0 ' +
    'WHERE village = ? AND item IS NOT NULL'
  ).bind(day, village).run();
  await env.DB.prepare('UPDATE plots SET watered_day = 0 WHERE village = ?').bind(village).run();

  // 3) 기력 회복 (잠들지 못하고 날이 바뀐 경우엔 조금 덜)
  const cap = await maxStamina(env, village);
  const restore = opts.passOut ? Math.round(cap * 0.6) : cap;
  await env.DB.prepare('UPDATE players SET stamina = ? WHERE village = ?').bind(restore, village).run();

  // 4) 잠자기 표시 지우기
  await env.DB.prepare('DELETE FROM sleeps WHERE village = ?').bind(village).run();

  return { ok: true, day: next, from: day, reports: perPlayer };
}

export async function harvestReport(env, player, day) {
  const r = await env.DB.prepare('SELECT * FROM shipment_reports WHERE player = ? AND day = ?').bind(player, day).first();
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
