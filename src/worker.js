// 포근한 마을 v17 — Cloudflare Worker (API + D1 + Durable Object)
// 픽셀 도트 2인 협동 농장 생활 게임. 공용 농장 하나를 둘이 함께 가꿉니다.
import {
  CROPS, ITEMS, SHOP_STOCK, START_ITEMS, START_COINS, STAMINA_COST, CLOCK,
  TILE, FARM, HOUSES, SPAWN, SPAWN2, initialObstacles, publicConfig, farmGroundOk, groundAt,
  MAP_W, MAP_H, buyPrice,
  TOOL_KINDS, TOOL_LEVELS, TOOL_NAMES, FARMING,
  toolTiles, toolSpec, staminaForTool, farmingLevel, farmingBonusChance,
  farmingProgress, farmingRewardText,
} from './world.js';
import { advanceDay, ensureVillage, parseReport } from './day.js';
import { lifeState, lifeAction, LIFE_ACTIONS, recordCollectionStmt, maxStamina } from './life.js';
import { ranchState, tend } from './ranch.js';
import { cook } from './kitchen.js';
import { weatherOf } from '../public/js/weather.js';

export { VillageHub } from './hub.js';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const fail = (error, message, status = 400) => json({ ok: false, error, message }, status);

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(len = 5) {
  const buf = crypto.getRandomValues(new Uint8Array(len));
  let s = '';
  for (const b of buf) s += ALPHABET[b % ALPHABET.length];
  return s;
}

async function auth(env, q) {
  const v = (q.v || '').toUpperCase();
  const p = q.p || '';
  const t = q.t || '';
  if (!v || !p || !t) return null;
  const row = await env.DB.prepare('SELECT * FROM players WHERE id = ? AND village = ?').bind(p, v).first();
  if (!row || row.token !== t) return null;
  return row;
}

// ── v12 도구 · 스킬 ───────────────────────────────────────
function progressFrom(toolRows, skillRows) {
  const tools = { hoe: 0, water: 0 };
  const skills = { farming: { xp: 0, level: 0 } };
  for (const r of toolRows || []) if (TOOL_KINDS.includes(r.tool)) tools[r.tool] = Number(r.level) || 0;
  for (const r of skillRows || []) if (r.skill === 'farming') skills.farming = { xp: Number(r.xp) || 0, level: Number(r.level) || 0 };
  return { tools, skills };
}

/** 마이그레이션 전에 만들어진 플레이어처럼 행이 없으면 기본값 행을 채워 둡니다. */
async function ensureProgressRows(env, pid, toolRows, skillRows) {
  if ((toolRows || []).length && (skillRows || []).length) return;
  await env.DB.batch([
    ...TOOL_KINDS.map((k) => env.DB.prepare('INSERT OR IGNORE INTO tools (player, tool, level, updated) VALUES (?,?,?,?)').bind(pid, k, 0, Date.now())),
    env.DB.prepare('INSERT OR IGNORE INTO skills (player, skill, xp, level, updated) VALUES (?,?,?,?,?)').bind(pid, 'farming', 0, 0, Date.now()),
  ]);
}

async function readProgress(env, pid) {
  try {
    const [t, s] = await env.DB.batch([
      env.DB.prepare('SELECT tool, level FROM tools WHERE player = ?').bind(pid),
      env.DB.prepare('SELECT skill, xp, level FROM skills WHERE player = ?').bind(pid),
    ]);
    await ensureProgressRows(env, pid, t.results, s.results);
    return progressFrom(t.results, s.results);
  } catch (err) {
    // 0005 마이그레이션이 아직 적용되지 않은 환경에서도 게임은 돌아가야 합니다.
    console.warn('[v12] tools/skills 읽기 실패', err && err.message);
    return progressFrom();
  }
}

/** 농사 XP 를 원자적으로 더하고(xp = xp + n), 레벨이 바뀌었으면 레벨도 맞춥니다. */
async function gainFarmingXp(env, pid, amount) {
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  if (!n) return { gained: 0, leveledUp: false };
  let row;
  try {
    row = await env.DB.prepare("UPDATE skills SET xp = xp + ?, updated = ? WHERE player = ? AND skill = 'farming' RETURNING xp, level")
      .bind(n, Date.now(), pid).first();
  } catch (err) {
    console.warn('[v12] XP 갱신 실패', err && err.message);
    return { gained: 0, leveledUp: false };
  }
  if (!row) return { gained: 0, leveledUp: false };
  const level = farmingLevel(row.xp);
  if (level !== row.level) {
    await env.DB.prepare("UPDATE skills SET level = ? WHERE player = ? AND skill = 'farming'").bind(level, pid).run();
  }
  return { xp: row.xp, level, gained: n, leveledUp: level > row.level, from: row.level, reward: farmingRewardText(level) };
}

/**
 * 한 사람이 보는 마을 상태 전체를 D1 batch 한 번(왕복 1회)으로 읽어 만듭니다.
 * 날짜에 묶인 조회는 villages.day 하위 질의로 같은 batch 안에서 풉니다.
 * 내 기력·동화·위치도 여기서 새로 읽으므로, 동작 뒤에 players 행을 다시 읽어 넘길 필요가 없습니다.
 */
async function buildState(env, me) {
  const v = me.village;
  const DAY = '(SELECT day FROM villages WHERE code = ?)';
  const reads = [
    env.DB.prepare('SELECT day FROM villages WHERE code = ?').bind(v),
    env.DB.prepare('SELECT id, name, character, shirt, slot, coins, stamina, x, y FROM players WHERE village = ? ORDER BY slot').bind(v),
    env.DB.prepare('SELECT * FROM plots WHERE village = ?').bind(v),
    env.DB.prepare('SELECT gx, gy, kind FROM obstacles WHERE village = ?').bind(v),
    env.DB.prepare('SELECT item, qty FROM inventory WHERE player = ? AND qty > 0').bind(me.id),
    env.DB.prepare(`SELECT item, qty, price FROM shipments WHERE village = ? AND player = ? AND day = ${DAY}`).bind(v, me.id, v),
    env.DB.prepare(`SELECT player FROM sleeps WHERE village = ? AND day = ${DAY}`).bind(v, v),
    env.DB.prepare(`SELECT * FROM shipment_reports WHERE player = ? AND day = ${DAY} - 1`).bind(me.id, v),
  ];
  const progReads = [
    env.DB.prepare('SELECT tool, level FROM tools WHERE player = ?').bind(me.id),
    env.DB.prepare('SELECT skill, xp, level FROM skills WHERE player = ?').bind(me.id),
  ];
  let rows, prog;
  try {
    rows = await env.DB.batch([...reads, ...progReads]);
    const [t, s] = rows.slice(reads.length);
    await ensureProgressRows(env, me.id, t.results, s.results);
    prog = progressFrom(t.results, s.results);
  } catch (err) {
    console.warn('[v12] tools/skills 읽기 실패', err && err.message);
    rows = await env.DB.batch(reads);
    prog = progressFrom();
  }
  const [villR, players, plots, obs, inv, ships, sleepers, reportRows] = rows;
  const day = villR.results[0] ? villR.results[0].day : (await ensureVillage(env, v)).day;
  const farmLv = prog.skills.farming.level;
  const report = parseReport(reportRows.results[0]);
  me = { ...me, ...(players.results.find((r) => r.id === me.id) || {}) };
  const plotsOut = plots.results.map((p) => {
    const c = p.item ? CROPS[p.item] : null;
    return {
      gx: p.gx, gy: p.gy, item: p.item || null, growth: p.growth,
      watered: p.watered_day === day,
      ready: !!c && p.growth >= c.growDays,
      growDays: c ? c.growDays : 0,
    };
  });
  const shipOut = ships.results.map((s) => ({ item: s.item, qty: s.qty, price: s.price }));
  let life = null;
  try {
    life = await lifeState(env, me, day);
  } catch (err) {
    // 0006 마이그레이션 전이어도 농사는 돌아가야 합니다.
    console.warn('[v17] life 상태 읽기 실패', err && err.message);
  }
  // v19 — 이 상태 읽기에서 방금 받은 이야기 완료 보상(동화·아이템)은 위 batch 뒤에 들어갔으니 여기서 더해 줍니다.
  const invOut = Object.fromEntries(inv.results.map((r) => [r.item, r.qty]));
  for (const rw of life?.story?.rewardsNew || []) {
    me.coins = Number(me.coins) + (rw.coins || 0);
    for (const [it, q] of Object.entries(rw.items || {})) invOut[it] = (invOut[it] || 0) + q;
    const mine = players.results.find((r) => r.id === me.id);
    if (mine) mine.coins = me.coins;
  }
  return {
    ok: true,
    village: { code: v, day },
    ranch: await ranchState(env.DB,v),
    day,
    // v21 — 시드 기반 날씨. 두 사람 화면이 갈라지지 않게 서버가 계산해 내려 줍니다.
    weather: { today: weatherOf(v, day), tomorrow: weatherOf(v, day + 1) },
    me: {
      id: me.id, name: me.name, character: me.character, shirt: me.shirt,
      coins: me.coins, stamina: me.stamina, slot: me.slot, x: me.x, y: me.y,
      maxStamina: life ? life.maxStamina : 100,
      tools: prog.tools,
      skills: prog.skills,
      farming: farmingProgress(prog.skills.farming.xp),
      staminaCost: {
        hoe: staminaForTool('hoe', prog.tools.hoe, farmLv),
        water: staminaForTool('water', prog.tools.water, farmLv),
      },
    },
    players: players.results.map((p) => ({
      id: p.id, name: p.name, character: p.character, shirt: p.shirt,
      slot: p.slot, coins: p.coins, stamina: p.stamina,
    })),
    plots: plotsOut,
    obstacles: obs.results.map((o) => ({ gx: o.gx, gy: o.gy, kind: o.kind })),
    inventory: invOut,
    shipments: shipOut,
    shipmentTotal: shipOut.reduce((n, s) => n + s.qty * s.price, 0),
    sleepers: sleepers.results.map((s) => s.player),
    report,
    life,
  };
}

async function startPlayer(env, code, slot, name, character, shirt) {
  const pid = 'p_' + crypto.randomUUID().slice(0, 8);
  const token = crypto.randomUUID().replace(/-/g, '');
  const spawn = slot === 1 ? SPAWN2 : SPAWN;
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO players (id, village, slot, name, character, shirt, coins, stamina, token, x, y, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    ).bind(pid, code, slot, name, character, shirt, START_COINS, 100, token, spawn.x, spawn.y, Date.now()),
    ...Object.entries(START_ITEMS).map(([item, qty]) =>
      env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, item, qty)
    ),
    ...TOOL_KINDS.map((k) =>
      env.DB.prepare('INSERT OR IGNORE INTO tools (player, tool, level, updated) VALUES (?,?,?,?)').bind(pid, k, 0, Date.now())
    ),
    env.DB.prepare('INSERT OR IGNORE INTO skills (player, skill, xp, level, updated) VALUES (?,?,?,?,?)').bind(pid, 'farming', 0, 0, Date.now()),
  ]);
  return { pid, token };
}

async function createVillage(env, body) {
  const name = String(body.name || '').trim().slice(0, 12);
  if (!name) return fail('name_required', '이름을 먼저 정해 주세요.');
  const character = body.character === 'girl' ? 'girl' : 'boy';
  const shirt = ['blue', 'peach', 'green', 'lilac'].includes(body.shirt) ? body.shirt : 'blue';

  let code = newCode();
  for (let i = 0; i < 8; i++) {
    const exists = await env.DB.prepare('SELECT code FROM villages WHERE code = ?').bind(code).first();
    if (!exists) break;
    code = newCode();
  }
  await env.DB.prepare('INSERT INTO villages (code, day, created_at) VALUES (?, 1, ?)').bind(code, Date.now()).run();
  // v22 — 어느 지도 배치에서 만들어진 마을인지 남깁니다(0010 이전 DB면 조용히 건너뜁니다).
  try {
    await env.DB.prepare('INSERT OR IGNORE INTO world_meta (code, map_version, updated_at) VALUES (?, 22, ?)')
      .bind(code, Date.now()).run();
  } catch { /* 0010 미적용 DB — 마이그레이션 후 채워집니다 */ }
  const seeded = initialObstacles(code);
  if (seeded.length) {
    await env.DB.batch(seeded.map((o) =>
      env.DB.prepare('INSERT INTO obstacles (village, gx, gy, kind) VALUES (?,?,?,?)').bind(code, o.gx, o.gy, o.kind)
    ));
  }
  const { pid, token } = await startPlayer(env, code, 0, name, character, shirt);
  const me = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(pid).first();
  return json({ ok: true, code, playerId: pid, token, state: await buildState(env, me) });
}

async function joinVillage(env, body) {
  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim().slice(0, 12);
  if (!name) return fail('name_required', '이름을 먼저 정해 주세요.');
  const village = await env.DB.prepare('SELECT * FROM villages WHERE code = ?').bind(code).first();
  if (!village) return fail('no_village', '그런 초대 코드는 없어요. 다시 확인해 주세요.');
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE village = ?').bind(code).first();
  if (count.n >= 2) return fail('village_full', '이 마을에는 이미 두 사람이 살고 있어요.');
  const character = body.character === 'girl' ? 'girl' : 'boy';
  const shirt = ['blue', 'peach', 'green', 'lilac'].includes(body.shirt) ? body.shirt : 'peach';
  const slot = count.n;
  const { pid, token } = await startPlayer(env, code, slot, name, character, shirt);
  const me = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(pid).first();
  return json({ ok: true, code, playerId: pid, token, state: await buildState(env, me) });
}

/** 지도 안 아무 칸(밭 바깥 장식 나무·잡초를 칠 때). */
function readMapTile(p) {
  const gx = Math.floor(Number(p.gx));
  const gy = Math.floor(Number(p.gy));
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;
  if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) return null;
  if (groundAt(gx, gy) === '#') return null;
  return { gx, gy };
}

function readTile(p) {
  const gx = Math.floor(Number(p.gx));
  const gy = Math.floor(Number(p.gy));
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;
  if (!farmGroundOk(gx, gy)) return null;
  return { gx, gy };
}

const dirOf = (p) => (['up', 'down', 'left', 'right'].includes(p.dir) ? p.dir : 'down');

// ── 원자적 동작 도우미 ────────────────────────────────────
// 한 동작은 D1 batch 한 번(= 트랜잭션 하나)으로 처리합니다. batch 안의 문장은 모두 같은
// "변경 전" 상태를 조건으로 검사하도록 순서를 짜서, 두 사람이 동시에 눌러도 아이템이 복사되거나
// 동화·재고·기력이 음수가 되지 않습니다. 드물게 조건이 엇갈리면(예: 기력은 냈는데 그 사이 상대가
// 먼저 치웠다) 바로 되돌려(환불) 줍니다.
const changes = (r) => Number((r && r.meta && (r.meta.changes ?? r.meta.rows_written)) || 0);
const DAY_OF = '(SELECT day FROM villages WHERE code = ?)';
const STAMINA_OK = '(SELECT stamina FROM players WHERE id = ?) >= ?';
const COINS_OK = '(SELECT coins FROM players WHERE id = ?) >= ?';
const HAS_ITEM = 'COALESCE((SELECT qty FROM inventory WHERE player = ? AND item = ?), 0) >= ?';

const spendStamina = (env, pid, cost) =>
  env.DB.prepare('UPDATE players SET stamina = stamina - ? WHERE id = ? AND stamina >= ?').bind(cost, pid, cost);
// 방금 낸 기력만 돌려주므로 상한을 두지 않습니다(v17 회관 1단계 뒤 최대 기력이 100을 넘을 수 있어서).
const refundStamina = (env, pid, cost) =>
  env.DB.prepare('UPDATE players SET stamina = stamina + ? WHERE id = ?').bind(cost, pid).run();
/** cond 가 참일 때만 가방에 넣습니다. cond 는 batch 의 변경 전 상태로 검사됩니다. */
const giveItemIf = (env, pid, item, qty, cond, binds) =>
  env.DB.prepare(
    `INSERT INTO inventory (player, item, qty) SELECT ?, ?, ? WHERE ${cond} ` +
    'ON CONFLICT(player, item) DO UPDATE SET qty = qty + excluded.qty'
  ).bind(pid, item, qty, ...binds);
const giveItem = (env, pid, item, qty) =>
  env.DB.prepare(
    'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
  ).bind(pid, item, qty);

const TIRED = () => fail('too_tired', '기력이 부족해요. 빵을 먹거나 집에서 자요.', 409);

/** 장애물마다 필요한 도구와 보상 */
const CLEAR_RULES = {
  weed: { tool: 'scythe', item: 'fiber', qty: 1, cost: STAMINA_COST.weed },
  branch: { tool: 'scythe', item: 'wood', qty: 1, cost: STAMINA_COST.weed },
  stone: { tool: 'pickaxe', item: 'stone', qty: 1, cost: STAMINA_COST.mine },
  tree: { tool: 'axe', item: 'wood', qty: 3, cost: STAMINA_COST.chop },
  // v20 2단계 — 밀린 자원 루프: 묘목은 도끼로 나뭇가지 2, 산딸기 덤불은 맨손으로 기력 회복용 열매.
  sapling: { tool: 'axe', item: 'wood', qty: 2, cost: STAMINA_COST.sapling },
  berry: { tool: 'hand', item: 'berry', qty: 1, cost: STAMINA_COST.weed },
};
const TOOL_LABEL = { scythe: '낫', pickaxe: '곡괭이', axe: '도끼', hand: '맨손' };

async function doAction(env, me, body) {
  const type = body.type;
  const p = body.payload || {};
  const v = me.village;

  if (LIFE_ACTIONS.has(type)) {
    const vill = await ensureVillage(env, v);
    let res;
    try {
      res = await lifeAction(env, me, type, p, {
        day: vill.day,
        minute: async () => {
          try {
            const r = await hubFor(env, v).fetch('https://hub.internal/clock?v=' + encodeURIComponent(v));
            const c = await r.json();
            return Number(c.minute) || 360;
          } catch { return 360; }
        },
      });
    } catch (err) {
      // 0006 마이그레이션 전(배포 순서가 바뀐 경우)에도 500 대신 알아듣는 안내를 돌려줍니다. 데이터는 건드리지 않습니다.
      console.warn('[v17] 마을 생활 동작 실패', err && err.message);
      return fail('life_unavailable', '마을 준비 중이에요. 잠시 후 다시 해 주세요.', 503);
    }
    if (!res.ok) return fail(res.error, res.message, res.status || 400);
    const { status, ...rest } = res;
    return json({ ...rest, state: await buildState(env, me) });   // buildState 가 내 기력·동화를 새로 읽습니다
  }

  if (type === 'till') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 밭을 만들 수 없어요.');
    const dir = dirOf(p);
    const [prog, [obsAll, plotsAll]] = await Promise.all([
      readProgress(env, me.id),
      env.DB.batch([
        env.DB.prepare('SELECT gx, gy FROM obstacles WHERE village = ?').bind(v),
        env.DB.prepare('SELECT gx, gy FROM plots WHERE village = ?').bind(v),
      ]),
    ]);
    const spec = toolSpec('hoe', prog.tools.hoe);
    const area = toolTiles(spec.shape, t.gx, t.gy, dir).filter((x) => farmGroundOk(x.gx, x.gy));
    const blocked = new Set(obsAll.results.map((o) => o.gx + ',' + o.gy));
    const tilled = new Set(plotsAll.results.map((o) => o.gx + ',' + o.gy));
    const targets = area.filter((x) => !blocked.has(x.gx + ',' + x.gy) && !tilled.has(x.gx + ',' + x.gy));
    if (!targets.length) {
      const first = area[0] || t;
      if (blocked.has(first.gx + ',' + first.gy)) return fail('blocked', '먼저 이 자리를 치워야 해요.');
      return fail('already_tilled', '이미 갈아 둔 밭이에요.');
    }
    const cost = staminaForTool('hoe', prog.tools.hoe, prog.skills.farming.level);
    const res = await env.DB.batch([
      ...targets.map((x) => env.DB.prepare(
        'INSERT OR IGNORE INTO plots (village, gx, gy, item, growth, watered_day, planted_day) ' +
        `SELECT ?, ?, ?, NULL, 0, 0, 0 WHERE ${STAMINA_OK} ` +
        'AND NOT EXISTS (SELECT 1 FROM obstacles WHERE village = ? AND gx = ? AND gy = ?)'
      ).bind(v, x.gx, x.gy, me.id, cost, v, x.gx, x.gy)),
      spendStamina(env, me.id, cost),
    ]);
    if (!changes(res[res.length - 1])) return TIRED();
    const done = targets.filter((_, i) => changes(res[i]) > 0);
    if (!done.length) {
      await refundStamina(env, me.id, cost);
      return fail('already_tilled', '이미 갈아 둔 밭이에요.');
    }
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.till * done.length);
    return json({ ok: true, applied: done.length, tiles: done, staminaCost: cost, xp, state: await buildState(env, me) });
  }

  if (type === 'plant') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 심을 수 없어요.');
    const seedId = String(p.seed || '');
    const cropId = (ITEMS[seedId] || {}).seed;
    if (!cropId) return fail('unknown_seed', '그건 씨앗이 아니에요.');
    // ① 빈 밭이고 씨앗이 있으면 심기 ② 씨앗 1개 쓰기 — 둘 다 변경 전 재고를 봅니다.
    const res = await env.DB.batch([
      env.DB.prepare(
        `UPDATE plots SET item = ?, growth = 0, watered_day = 0, planted_day = ${DAY_OF} ` +
        `WHERE village = ? AND gx = ? AND gy = ? AND item IS NULL AND ${HAS_ITEM}`
      ).bind(cropId, v, v, t.gx, t.gy, me.id, seedId, 1),
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ? AND qty >= 1').bind(me.id, seedId),
    ]);
    const planted = changes(res[0]);
    const took = changes(res[1]);
    if (!planted) {
      if (took) await giveItem(env, me.id, seedId, 1).run(); // 그 사이 상대가 먼저 심었다면 씨앗을 돌려줍니다
      const plot = await env.DB.prepare('SELECT item FROM plots WHERE village = ? AND gx = ? AND gy = ?').bind(v, t.gx, t.gy).first();
      if (!plot) return fail('not_tilled', '괭이로 밭을 먼저 갈아 주세요.');
      if (plot.item) return fail('plot_busy', '이미 자라고 있어요.');
      return fail('no_item', '가방에 그 씨앗이 없어요.');
    }
    await gainFarmingXp(env, me.id, FARMING.xp.plant);
    return json({ ok: true, planted: { gx: t.gx, gy: t.gy, item: cropId }, state: await buildState(env, me) });
  }

  if (type === 'water') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 물을 줄 수 없어요.');
    const dir = dirOf(p);
    const [vill, prog, rows] = await Promise.all([
      ensureVillage(env, v),
      readProgress(env, me.id),
      env.DB.prepare('SELECT gx, gy, item, watered_day FROM plots WHERE village = ?').bind(v).all(),
    ]);
    // v21 — 비 오는 날에는 밭이 이미 촉촉합니다(날이 바뀔 때 서버가 물을 채워 둠).
    if (weatherOf(v, vill.day) === 'rain') return fail('rain_watered', '비가 와서 밭이 이미 촉촉해요.');
    const spec = toolSpec('water', prog.tools.water);
    const area = toolTiles(spec.shape, t.gx, t.gy, dir).filter((x) => farmGroundOk(x.gx, x.gy));
    const byKey = new Map(rows.results.map((r) => [r.gx + ',' + r.gy, r]));
    const targets = area.filter((x) => {
      const pl = byKey.get(x.gx + ',' + x.gy);
      return pl && pl.item && pl.watered_day !== vill.day;
    });
    if (!targets.length) {
      const first = area.map((x) => byKey.get(x.gx + ',' + x.gy)).find(Boolean);
      if (!first || !first.item) return fail('no_crop', '그 칸엔 자라는 게 없어요.');
      return fail('already_watered', '오늘은 이미 물을 줬어요.');
    }
    // v21 동시 작업 — 물주기는 기력이 1이라 깎을 것이 없습니다(최소 1 유지). 대신 친구와 함께면
    // 물을 준 칸에 붙어 있는 마른 밭 한 칸을 같은 기력으로 더 줍니다(추가 작업 보너스).
    const buddy = coopBuddy(await hubPeers(env, v), me.id, p);
    let extra = 0;
    if (buddy) {
      const seen = new Set(targets.map((x) => x.gx + ',' + x.gy));
      for (const x of [...targets]) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const gx = x.gx + dx, gy = x.gy + dy, k = gx + ',' + gy;
          if (seen.has(k)) continue;
          const pl = byKey.get(k);
          if (pl && pl.item && pl.watered_day !== vill.day) {
            seen.add(k);
            targets.push({ gx, gy });
            extra++;
            break;
          }
        }
        if (extra >= 2) break;
      }
    }
    const cost = staminaForTool('water', prog.tools.water, prog.skills.farming.level);
    const res = await env.DB.batch([
      ...targets.map((x) => env.DB.prepare(
        `UPDATE plots SET watered_day = ${DAY_OF} WHERE village = ? AND gx = ? AND gy = ? ` +
        `AND item IS NOT NULL AND watered_day != ${DAY_OF} AND ${STAMINA_OK}`
      ).bind(v, v, x.gx, x.gy, v, me.id, cost)),
      spendStamina(env, me.id, cost),
    ]);
    if (!changes(res[res.length - 1])) return fail('too_tired', '기력이 부족해요.', 409);
    const done = targets.filter((_, i) => changes(res[i]) > 0);
    if (!done.length) {
      await refundStamina(env, me.id, cost);
      return fail('already_watered', '오늘은 이미 물을 줬어요.');
    }
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.water * done.length);
    return json({
      ok: true, applied: done.length, tiles: done, staminaCost: cost, xp,
      coop: buddy ? { with: buddy.id, name: buddy.name, kind: 'water', extra } : null,
      state: await buildState(env, me),
    });
  }

  if (type === 'harvest') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 거둘 게 없어요.');
    const [plot, prog] = await Promise.all([
      env.DB.prepare('SELECT item, growth FROM plots WHERE village = ? AND gx = ? AND gy = ?').bind(v, t.gx, t.gy).first(),
      readProgress(env, me.id),
    ]);
    if (!plot || !plot.item) return fail('no_crop', '그 칸엔 자라는 게 없어요.');
    const crop = CROPS[plot.item];
    if (!crop) return fail('unknown_crop', '알 수 없는 작물이에요.');
    if (plot.growth < crop.growDays) {
      return fail('not_ready', `아직 자라는 중이에요. ${crop.growDays - plot.growth}일 더 걸려요.`);
    }
    const cost = STAMINA_COST.harvest;
    const buddy = coopBuddy(await hubPeers(env, v), me.id, p);
    const bonusChance = Math.min(0.6, farmingBonusChance(prog.skills.farming.level) + (buddy ? 0.10 : 0));
    const bonus = bonusChance > 0 && Math.random() < bonusChance ? 1 : 0;
    const got = 1 + bonus;
    const READY = 'EXISTS (SELECT 1 FROM plots WHERE village = ? AND gx = ? AND gy = ? AND item = ? AND growth >= ?)';
    const rb = [v, t.gx, t.gy, plot.item, crop.growDays];
    const res = await env.DB.batch([
      giveItemIf(env, me.id, plot.item, got, `${READY} AND ${STAMINA_OK}`, [...rb, me.id, cost]),
      env.DB.prepare(
        'UPDATE plots SET item = NULL, growth = 0, watered_day = 0 ' +
        `WHERE village = ? AND gx = ? AND gy = ? AND item = ? AND growth >= ? AND ${STAMINA_OK}`
      ).bind(...rb, me.id, cost),
      spendStamina(env, me.id, cost),
    ]);
    if (!changes(res[2])) return fail('too_tired', '기력이 부족해요.', 409);
    if (!changes(res[1])) {
      await refundStamina(env, me.id, cost);
      return fail('no_crop', '방금 다른 사람이 거뒀어요.');
    }
    try {
      // v17 도감: 거둔 작물 기록 (0006 전이면 건너뜀). 위 batch 가 성공한 경우에만 옵니다.
      await recordCollectionStmt(env, me.id, plot.item, got, (await ensureVillage(env, v)).day).run();
    } catch { /* 0006 전 */ }
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.harvest);
    return json({
      ok: true, harvested: { item: plot.item, name: crop.name, qty: got, bonus },
      coop: buddy ? { with: buddy.id, name: buddy.name, kind: 'harvest', pct: 10 } : null,
      xp,
      state: await buildState(env, me),
    });
  }

  if (type === 'clear') {
    // 1단계 — 농장 장식 나무는 밭 바깥(마당·들)에도 서 있어서 farmGroundOk 로는 걸립니다.
    //   지도 안이면 어디든 그 자리에 있는 장애물을 칠 수 있게 합니다.
    const t = readTile(p) || readMapTile(p);
    if (!t) return fail('bad_tile', '여기엔 치울 게 없어요.');
    const ob = await env.DB.prepare('SELECT kind FROM obstacles WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (!ob) return fail('nothing', '여기엔 아무것도 없어요.');
    const rule = CLEAR_RULES[ob.kind];
    if (!rule) return fail('nothing', '치울 수 없는 것이에요.');
    if (p.tool !== rule.tool) return fail('wrong_tool', `이건 ${TOOL_LABEL[rule.tool] || '다른 도구'}이 필요해요.`);
    // v21 — 친구와 가까이서 함께 벌목하면 기력 1을 덜 씁니다(나무·묘목만).
    const buddy = (ob.kind === 'tree' || ob.kind === 'sapling') ? coopBuddy(await hubPeers(env, v), me.id, p) : null;
    const cost = Math.max(1, rule.cost - (buddy ? 1 : 0));
    const HERE = 'EXISTS (SELECT 1 FROM obstacles WHERE village = ? AND gx = ? AND gy = ? AND kind = ?)';
    const ob4 = [v, t.gx, t.gy, ob.kind];
    const res = await env.DB.batch([
      giveItemIf(env, me.id, rule.item, rule.qty, `${HERE} AND ${STAMINA_OK}`, [...ob4, me.id, cost]),
      env.DB.prepare(`DELETE FROM obstacles WHERE village = ? AND gx = ? AND gy = ? AND kind = ? AND ${STAMINA_OK}`)
        .bind(...ob4, me.id, cost),
      spendStamina(env, me.id, cost),
    ]);
    if (!changes(res[2])) return fail('too_tired', '기력이 부족해요.', 409);
    if (!changes(res[1])) {
      await refundStamina(env, me.id, cost);
      return fail('nothing', '방금 다른 사람이 치웠어요.');
    }
    return json({
      ok: true, cleared: { kind: ob.kind, item: rule.item, qty: rule.qty, gx: t.gx, gy: t.gy },
      coop: buddy ? { with: buddy.id, name: buddy.name, kind: 'chop', save: rule.cost - cost } : null,
      state: await buildState(env, me),
    });
  }

  if (type === 'ranch') {
    const ok = await tend(env.DB,me,p);
    const state = await buildState(env,me);
    return ok ? json({ok,state}) : json({ok:false,error:'ranch_changed',
      message:'동화와 축사 상태를 다시 확인해 주세요.',state},409);
  }
  if (type === 'cook') {
    const error = await cook(env.DB, me.id, v, p.item);
    if (error === 'unknown_recipe') return fail(error, '등록되지 않은 요리예요.');
    if (error === 'locked_recipe') return fail(error, '회관을 더 복원하면 만들 수 있어요.');
    if (error) return fail(error, '요리 재료가 부족해요.');
    return json({ ok: true, cooked: p.item, state: await buildState(env, me) });
  }
  if (type === 'ship') {
    const item = String(p.item || '');
    const meta = ITEMS[item];
    if (!meta) return fail('unknown_item', '그건 출하할 수 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그게 없어요.');
    const qty = Math.max(1, Math.min(inv.qty, Math.floor(Number(p.qty) || inv.qty)));
    const res = await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO shipments (village, player, day, item, qty, price) SELECT ?, ?, ${DAY_OF}, ?, ?, ? WHERE ${HAS_ITEM}`
      ).bind(v, me.id, v, item, qty, meta.price, me.id, item, qty),
      env.DB.prepare('UPDATE inventory SET qty = qty - ? WHERE player = ? AND item = ? AND qty >= ?').bind(qty, me.id, item, qty),
    ]);
    if (!changes(res[1])) return fail('no_item', '가방에 그게 없어요.');
  } else if (type === 'give') {
    // v21 — 가까이 있는 친구에게 손에 든 것을 건넵니다. 거리·장면은 실시간 허브(웹소켓) 위치로 보고,
    // 재고 이동은 batch 한 번 안에서 "변경 전 내 재고" 조건을 두 문장에 같이 걸어 함께 성공/실패하게 합니다.
    const to = String(p.to || '');
    const item = String(p.item || '');
    if (!to || to === me.id) return fail('bad_target', '건넬 친구를 찾지 못했어요.');
    if (!ITEMS[item]) return fail('unknown_item', '그건 건넬 수 없어요.');
    const other = await env.DB.prepare('SELECT id, name FROM players WHERE id = ? AND village = ?').bind(to, v).first();
    if (!other) return fail('no_friend', '같은 마을 친구에게만 건넬 수 있어요.');
    const has = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, item).first();
    const owned = Math.max(0, Number(has?.qty) || 0);
    if (!owned) return fail('no_item', '가방에 그게 없어요.');
    const qty = Math.max(1, Math.min(owned, Math.floor(Number(p.qty) || 1)));
    // 거리 확인 — 허브가 알고 있는 두 사람의 실시간 위치. 허브가 없으면(혹은 오프라인) 좌표를 믿지 않고 통과시키되,
    // 실시간 위치가 있으면 3칸(48px) 밖은 거절합니다.
    const peers = await hubPeers(env, v);
    const mine = livePos(peers, me.id, p);
    const theirs = peers.find((x) => x && x.id === to) || null;
    if (mine && theirs) {
      if (p.scene && theirs.scene && theirs.scene !== p.scene) return fail('far', '같은 곳에 있을 때 건넬 수 있어요.');
      const dist = Math.hypot(Number(theirs.x) - mine.x, Number(theirs.y) - mine.y);
      if (Number.isFinite(dist) && dist > 56) return fail('far', '조금 더 가까이 가서 건네요.');
    }
    const res = await env.DB.batch([
      giveItemIf(env, to, item, qty, HAS_ITEM, [me.id, item, qty]),
      env.DB.prepare('UPDATE inventory SET qty = qty - ? WHERE player = ? AND item = ? AND qty >= ?').bind(qty, me.id, item, qty),
    ]);
    if (!changes(res[1])) return fail('no_item', '가방에 그게 모자라요.');
    if (!changes(res[0])) {
      // 이론상 오지 않는 경우(두 문장이 같은 조건을 봐서 함께 성공/실패). 방어적으로 되돌립니다.
      await env.DB.prepare('UPDATE inventory SET qty = qty + ? WHERE player = ? AND item = ?').bind(qty, me.id, item).run();
      return fail('busy', '잠시 후 다시 해 주세요.', 409);
    }
    return json({
      ok: true,
      gift: { to, name: other.name || '친구', item, qty },
      state: await buildState(env, me),
    });
  } else if (type === 'buy') {
    const item = String(p.item || '');
    if (!SHOP_STOCK.includes(item)) return fail('unknown_item', '그건 가게에서 팔지 않아요.');
    const qty = Math.max(1, Math.min(9, Math.floor(Number(p.qty) || 1)));
    const total = buyPrice(item) * qty;
    const res = await env.DB.batch([
      giveItemIf(env, me.id, item, qty, COINS_OK, [me.id, total]),
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ?').bind(total, me.id, total),
    ]);
    if (!changes(res[1])) return fail('not_enough_coins', '동화가 모자라요.');
  } else if (type === 'eat') {
    const item = String(p.item || '');
    const meta = ITEMS[item];
    if (!meta || !meta.stamina) return fail('unknown_item', '먹을 수 있는 게 아니에요.');
    const res = await env.DB.batch([
      env.DB.prepare(`UPDATE players SET stamina = MIN(?, stamina + ?) WHERE id = ? AND ${HAS_ITEM}`)
        .bind(await maxStamina(env, v), meta.stamina, me.id, me.id, item, 1),
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ? AND qty >= 1').bind(me.id, item),
    ]);
    if (!changes(res[1])) return fail('no_item', '가방에 그게 없어요.');
    return json({ ok: true, ate: { item, stamina: meta.stamina }, state: await buildState(env, me) });
  } else if (type === 'upgrade') {
    const tool = String(p.tool || '');
    if (!TOOL_KINDS.includes(tool)) return fail('unknown_tool', '그런 도구는 없어요.');
    const prog = await readProgress(env, me.id);
    const cur = Number(prog.tools[tool]) || 0;
    const list = TOOL_LEVELS[tool];
    if (cur >= list.length - 1) return fail('max_level', '이미 가장 좋은 도구예요.');
    const next = list[cur + 1];
    // ① 등급이 그대로이고 동화가 충분하면 강화 ② 동화 차감 — 둘 다 변경 전 동화를 봅니다.
    const res = await env.DB.batch([
      env.DB.prepare(`UPDATE tools SET level = ?, updated = ? WHERE player = ? AND tool = ? AND level = ? AND ${COINS_OK}`)
        .bind(cur + 1, Date.now(), me.id, tool, cur, me.id, next.coins),
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ?').bind(next.coins, me.id, next.coins),
    ]);
    if (!changes(res[1])) return fail('not_enough_coins', `동화가 ${Math.max(1, next.coins - me.coins)} 부족해요.`, 409);
    if (!changes(res[0])) {
      // 다른 창에서 먼저 강화했다면 낸 동화를 돌려줍니다.
      await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(next.coins, me.id).run();
      return fail('busy', '이미 강화됐어요. 다시 확인해 주세요.', 409);
    }
    return json({
      ok: true,
      upgraded: { tool, name: TOOL_NAMES[tool], from: cur, to: cur + 1, coins: next.coins, label: next.label },
      state: await buildState(env, me),
    });
  } else if (type === 'grant') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const coins = Math.max(0, Math.min(5000, Number(p.coins) || 0));
    if (coins) await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(coins, me.id).run();
    if (p.item && ITEMS[p.item]) await giveItem(env, me.id, p.item, Math.max(1, Math.min(20, Number(p.qty) || 1))).run();
    if (p.stamina) await env.DB.prepare('UPDATE players SET stamina = ? WHERE id = ?').bind(await maxStamina(env, v), me.id).run();
    if (p.setStamina != null) await env.DB.prepare('UPDATE players SET stamina = ? WHERE id = ?').bind(Math.max(0, Math.min(await maxStamina(env, v), Number(p.setStamina) || 0)), me.id).run();
  } else if (type === 'sethall') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const st = Math.max(0, Math.min(5, Math.floor(Number(p.stage) || 0)));
    const vd = (await ensureVillage(env, v)).day;
    await env.DB.prepare('INSERT OR IGNORE INTO village_meta (village, hall_stage, ending_day, jars, updated) VALUES (?,0,0,0,0)').bind(v).run();
    await env.DB.prepare('UPDATE village_meta SET hall_stage = ?, ending_day = ? WHERE village = ?').bind(st, st >= 5 ? vd : 0, v).run();
  } else if (type === 'growall') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    await env.DB.prepare('UPDATE plots SET growth = growth + 9, watered_day = 0 WHERE village = ? AND item IS NOT NULL')
      .bind(v).run();
  } else if (type === 'endday') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const res = await advanceDay(env, v, p.day);
    return json({ ok: res.ok, day: res.day, respawned: res.respawned || 0, state: await buildState(env, me) });
  } else {
    return fail('unknown_action', '없는 동작이에요.');
  }

  return json({ ok: true, state: await buildState(env, me) });
}

function hubFor(env, village) {
  return env.VILLAGE_HUB.get(env.VILLAGE_HUB.idFromName(village));
}

// ── v21 2인 협동 ────────────────────────────────────────
// D1 의 players.x/y 는 입장할 때 자리만 저장하므로(이동해도 갱신하지 않음), 거리 판정은
// 두 사람의 실시간 위치를 들고 있는 허브(웹소켓 attachment)에 물어봅니다.
const COOP_PX = 48;         // 3칸
const COOP_ACTIVE_MS = 9000; // 친구도 최근에 도구를 썼을 때만(한 명만 일하고 보너스 받는 것 방지)

async function hubPeers(env, village) {
  try {
    const res = await hubFor(env, village).fetch('https://hub.internal/peers?v=' + encodeURIComponent(village));
    const data = await res.json();
    return Array.isArray(data.peers) ? data.peers : [];
  } catch {
    return [];
  }
}

/** 내 실시간 위치 — 허브 → 요청에 실린 좌표 순서로. 둘 다 없으면 null. */
function livePos(peers, id, p) {
  const mine = peers.find((x) => x && x.id === id && Number.isFinite(Number(x.x)) && Number.isFinite(Number(x.y)));
  if (mine) return { x: Number(mine.x), y: Number(mine.y), scene: String(mine.scene || '') };
  const x = Number(p && p.x), y = Number(p && p.y);
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y, scene: String((p && p.scene) || '') };
  return null;
}

/** 3칸 안에서 같은 장면에 있고 최근에 일한 친구. 없으면 null. */
function coopBuddy(peers, id, p) {
  const mine = livePos(peers, id, p);
  if (!mine) return null;
  const now = Date.now();
  let best = null, bd = COOP_PX;
  for (const x of peers) {
    if (!x || x.id === id) continue;
    if (p && p.scene && x.scene && x.scene !== p.scene) continue;
    if (!x.workAt || now - Number(x.workAt) > COOP_ACTIVE_MS) continue;
    const dx = Number(x.x) - mine.x, dy = Number(x.y) - mine.y;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) continue;
    const d = Math.hypot(dx, dy);
    if (d <= bd) { bd = d; best = x; }
  }
  return best;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // v23의 빈 구역 채우기 + v24 주방 · v25 목장/동행이 함께 들어간 빌드입니다.
    if (path === '/health') return json({ ok: true, service: 'cozy-village', version: 'v25-eundong-ranch', build: 'v25.1-zones-ranch' });
    if (path === '/api/config') return json({ ok: true, config: publicConfig() });


    if (path === '/ws') {
      const me = await auth(env, Object.fromEntries(url.searchParams));
      if (!me) return fail('auth', '다시 입장해 주세요.', 401);
      // 허브에는 클라이언트가 보낸 값 대신 DB 에 있는 내 정보를 넘깁니다(이름·슬롯 위조 방지, 토큰은 빼고).
      const fwd = new URL(request.url);
      for (const k of [...fwd.searchParams.keys()]) fwd.searchParams.delete(k);
      fwd.searchParams.set('v', me.village);
      fwd.searchParams.set('p', me.id);
      fwd.searchParams.set('n', me.name);
      fwd.searchParams.set('ch', me.character === 'girl' ? 'girl' : 'boy');
      fwd.searchParams.set('sh', me.shirt || 'blue');
      fwd.searchParams.set('s', String(me.slot || 0));
      return hubFor(env, me.village).fetch(new Request(fwd, request));
    }

    if (path.startsWith('/api/')) {
      let body = {};
      if (request.method === 'POST') {
        try { body = await request.json(); } catch { body = {}; }
      }
      if (path === '/api/village/create' && request.method === 'POST') return createVillage(env, body);
      if (path === '/api/village/join' && request.method === 'POST') return joinVillage(env, body);
      if (path === '/api/state') {
        const me = await auth(env, Object.fromEntries(url.searchParams));
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        return json(await buildState(env, me));
      }
      if (path === '/api/clock') {
        const me = await auth(env, Object.fromEntries(url.searchParams));
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(env, me.village).fetch('https://hub.internal/clock?v=' + encodeURIComponent(me.village));
        return new Response(res.body, {
          status: res.status,
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      }
      if (path === '/api/sleep' && request.method === 'POST') {
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(env, me.village).fetch(
          'https://hub.internal/sleep?p=' + encodeURIComponent(me.id) + '&v=' + encodeURIComponent(me.village),
          { method: 'POST' }
        );
        const data = await res.json();
        return json({ ...data, state: data.ok ? await buildState(env, me) : undefined });
      }
      if (path === '/api/debug/clock' && request.method === 'POST') {
        if (env.TEST_MODE !== '1') return fail('not_found', '없는 주소예요.', 404);
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const q = new URLSearchParams({ v: me.village });
        if (body.minute != null) q.set('m', String(body.minute));
        if (body.day != null) q.set('d', String(body.day));
        const res = await hubFor(env, me.village).fetch('https://hub.internal/setclock?' + q, { method: 'POST' });
        return json({ ok: true, clock: await res.json() });
      }
      if (path === '/api/debug/endday' && request.method === 'POST') {
        if (env.TEST_MODE !== '1') return fail('not_found', '없는 주소예요.', 404);
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(env, me.village).fetch('https://hub.internal/endday?v=' + encodeURIComponent(me.village), { method: 'POST' });
        return json({ ok: true, ...(await res.json()) });
      }
      if (path === '/api/action' && request.method === 'POST') {
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        return doAction(env, me, body);
      }
      return fail('not_found', '없는 주소예요.', 404);
    }

    return env.ASSETS.fetch(request);
  },
};
