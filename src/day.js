// 포근한 마을 — 하루 마감(날짜 넘기기) 공용 로직
// DO(마을 시계)와 Worker(잠자기 API) 양쪽에서 같은 함수를 씁니다.
import { CROPS, FURNITURE, SEED_ITEMS, rollShop, seasonLabel } from './game.js';

export async function ensureDay(env, village) {
  let row = await env.DB.prepare('SELECT day, shop FROM village_days WHERE village = ?').bind(village).first();
  if (!row) {
    const shop = JSON.stringify(rollShop(village, 1));
    await env.DB.prepare(
      'INSERT OR IGNORE INTO village_days (village, day, shop, created_at) VALUES (?,?,?,?)'
    ).bind(village, 1, shop, Date.now()).run();
    row = await env.DB.prepare('SELECT day, shop FROM village_days WHERE village = ?').bind(village).first();
  }
  let shop = null;
  try {
    shop = JSON.parse(row.shop || '{}');
  } catch {
    shop = null;
  }
  if (!shop || !Array.isArray(shop.slots) || shop.day !== row.day) {
    shop = rollShop(village, row.day);
    await env.DB.prepare('UPDATE village_days SET shop = ? WHERE village = ?').bind(JSON.stringify(shop), village).run();
  }
  return { day: row.day, shop, season: seasonLabel(row.day) };
}

// 하루를 넘깁니다. 같은 날에 두 번 불려도 두 번 넘어가지 않습니다.
export async function advanceDay(env, village, expectedDay) {
  const from = Number(expectedDay) || 0;
  const current = await env.DB.prepare('SELECT day FROM village_days WHERE village = ?').bind(village).first();
  if (!current) await ensureDay(env, village);
  const day = current ? current.day : (await ensureDay(env, village)).day;
  if (from && day !== from) return { ok: false, already: true, day };

  const next = day + 1;
  const shop = rollShop(village, next);
  const upd = await env.DB.prepare('UPDATE village_days SET day = ?, shop = ? WHERE village = ? AND day = ?')
    .bind(next, JSON.stringify(shop), village, day).run();
  const changed = (upd.meta && (upd.meta.changes ?? upd.meta.rows_written)) || 0;
  if (!changed) return { ok: false, already: true, day };

  // 1) 작물 성장: 하루 +1, 물을 준 밭은 +1 더
  await env.DB.prepare(
    'UPDATE crops SET growth = growth + 1 + CASE WHEN watered_day = ? THEN 1 ELSE 0 END WHERE village = ?'
  ).bind(day, village).run();

  // 2) 채집 자리 새로 나기
  await env.DB.prepare(
    'DELETE FROM collected_day WHERE player IN (SELECT id FROM players WHERE village = ?)'
  ).bind(village).run();

  // 3) 잠자기 표시 지우기
  await env.DB.prepare('DELETE FROM sleeps WHERE village = ?').bind(village).run();

  // 4) 주민 선물 횟수는 날짜 키로 자연히 새로 시작합니다.
  return { ok: true, day: next, shop, season: seasonLabel(next) };
}

export function cropInfo(item) {
  return CROPS[item] || null;
}

export function totalCodexItems() {
  return { collect: 11, crop: Object.keys(CROPS).length, furniture: Object.keys(FURNITURE).length, seed: Object.keys(SEED_ITEMS).length };
}
