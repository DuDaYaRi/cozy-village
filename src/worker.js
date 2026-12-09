// 포근한 마을 v17 — Cloudflare Worker (API + D1 + Durable Object)
// 픽셀 도트 2인 협동 농장 생활 게임. 공용 농장 하나를 둘이 함께 가꿉니다.
import {
  CROPS, ITEMS, SHOP_STOCK, START_ITEMS, START_COINS, STAMINA_COST,
  TILE, FARM, HOUSES, SPAWN, SPAWN2, initialObstacles, publicConfig, farmGroundOk, groundAt,
  TOOL_KINDS, TOOL_LEVELS, TOOL_NAMES, FARMING,
  toolTiles, toolSpec, staminaForTool, farmingLevel, farmingBonusChance,
  farmingProgress, farmingRewardText,
} from './world.js';
import { advanceDay, ensureVillage, harvestReport } from './day.js';
import { lifeState, lifeAction, LIFE_ACTIONS, recordCollectionStmt, maxStamina } from './life.js';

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
async function readProgress(env, pid) {
  const tools = { hoe: 0, water: 0 };
  const skills = { farming: { xp: 0, level: 0 } };
  try {
    const [t, s] = await Promise.all([
      env.DB.prepare('SELECT tool, level FROM tools WHERE player = ?').bind(pid).all(),
      env.DB.prepare('SELECT skill, xp, level FROM skills WHERE player = ?').bind(pid).all(),
    ]);
    for (const r of t.results || []) if (TOOL_KINDS.includes(r.tool)) tools[r.tool] = Number(r.level) || 0;
    for (const r of s.results || []) if (r.skill === 'farming') skills.farming = { xp: Number(r.xp) || 0, level: Number(r.level) || 0 };
    // 행이 없으면(마이그레이션 전에 만들어진 플레이어) 기본값을 채워 둡니다.
    if (!(t.results || []).length || !(s.results || []).length) {
      await Promise.all([
        ...TOOL_KINDS.map((k) => env.DB.prepare('INSERT OR IGNORE INTO tools (player, tool, level, updated) VALUES (?,?,?,?)').bind(pid, k, 0, Date.now()).run()),
        env.DB.prepare('INSERT OR IGNORE INTO skills (player, skill, xp, level, updated) VALUES (?,?,?,?,?)').bind(pid, 'farming', 0, 0, Date.now()).run(),
      ]);
    }
  } catch (err) {
    // 0005 마이그레이션이 아직 적용되지 않은 환경에서도 게임은 돌아가야 합니다.
    console.warn('[v12] tools/skills 읽기 실패', err && err.message);
  }
  return { tools, skills };
}

async function gainFarmingXp(env, pid, amount, cur) {
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  if (!n) return { ...cur, gained: 0, leveledUp: false };
  const xp = cur.xp + n;
  const level = farmingLevel(xp);
  if (level !== cur.level) {
    await env.DB.prepare('UPDATE skills SET xp = ?, level = ?, updated = ? WHERE player = ? AND skill = ?')
      .bind(xp, level, Date.now(), pid, 'farming').run();
  } else {
    await env.DB.prepare('UPDATE skills SET xp = ?, updated = ? WHERE player = ? AND skill = ?')
      .bind(xp, Date.now(), pid, 'farming').run();
  }
  return { xp, level, gained: n, leveledUp: level > cur.level, from: cur.level, reward: farmingRewardText(level) };
}

async function buildState(env, me) {
  const v = me.village;
  const vill = await ensureVillage(env, v);
  const day = vill.day;
  const prog = await readProgress(env, me.id);
  const farmLv = prog.skills.farming.level;
  const [players, plots, obs, inv, ships, sleepers, report] = await Promise.all([
    env.DB.prepare('SELECT id, name, character, shirt, slot, coins, stamina FROM players WHERE village = ? ORDER BY slot').bind(v).all(),
    env.DB.prepare('SELECT * FROM plots WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT gx, gy, kind FROM obstacles WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT item, qty FROM inventory WHERE player = ? AND qty > 0').bind(me.id).all(),
    env.DB.prepare('SELECT item, qty, price FROM shipments WHERE village = ? AND player = ? AND day = ?').bind(v, me.id, day).all(),
    env.DB.prepare('SELECT player FROM sleeps WHERE village = ? AND day = ?').bind(v, day).all(),
    harvestReport(env, me.id, day - 1),
  ]);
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
  return {
    ok: true,
    village: { code: v, day },
    day,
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
    inventory: Object.fromEntries(inv.results.map((r) => [r.item, r.qty])),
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

function readTile(p) {
  const gx = Math.floor(Number(p.gx));
  const gy = Math.floor(Number(p.gy));
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;
  if (!farmGroundOk(gx, gy)) return null;
  return { gx, gy };
}

const dirOf = (p) => (['up', 'down', 'left', 'right'].includes(p.dir) ? p.dir : 'down');

async function takeStamina(env, me, cost) {
  if (me.stamina < cost) return false;
  if (cost > 0) await env.DB.prepare('UPDATE players SET stamina = stamina - ? WHERE id = ?').bind(cost, me.id).run();
  return true;
}

async function addItem(env, player, item, qty = 1) {
  await env.DB.prepare(
    'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
  ).bind(player, item, qty).run();
}

async function doAction(env, me, body) {
  const type = body.type;
  const p = body.payload || {};
  const v = me.village;

  if (LIFE_ACTIONS.has(type)) {
    const vill = await ensureVillage(env, v);
    const res = await lifeAction(env, me, type, p, {
      day: vill.day,
      minute: async () => {
        try {
          const r = await hubFor(env, v).fetch('https://hub.internal/clock?v=' + encodeURIComponent(v));
          const c = await r.json();
          return Number(c.minute) || 360;
        } catch { return 360; }
      },
    });
    if (!res.ok) return fail(res.error, res.message, res.status || 400);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    const { status, ...rest } = res;
    return json({ ...rest, state: await buildState(env, fresh) });
  }

  if (type === 'till') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 밭을 만들 수 없어요.');
    const dir = dirOf(p);
    const prog = await readProgress(env, me.id);
    const farmLv = prog.skills.farming.level;
    const spec = toolSpec('hoe', prog.tools.hoe);
    const area = toolTiles(spec.shape, t.gx, t.gy, dir).filter((x) => farmGroundOk(x.gx, x.gy));
    const [obsAll, plotsAll] = await Promise.all([
      env.DB.prepare('SELECT gx, gy FROM obstacles WHERE village = ?').bind(v).all(),
      env.DB.prepare('SELECT gx, gy FROM plots WHERE village = ?').bind(v).all(),
    ]);
    const blocked = new Set(obsAll.results.map((o) => o.gx + ',' + o.gy));
    const tilled = new Set(plotsAll.results.map((o) => o.gx + ',' + o.gy));
    const targets = area.filter((x) => !blocked.has(x.gx + ',' + x.gy) && !tilled.has(x.gx + ',' + x.gy));
    if (!targets.length) {
      const first = area[0] || t;
      if (blocked.has(first.gx + ',' + first.gy)) return fail('blocked', '먼저 이 자리를 치워야 해요.');
      return fail('already_tilled', '이미 갈아 둔 밭이에요.');
    }
    const cost = staminaForTool('hoe', prog.tools.hoe, farmLv);
    if (!(await takeStamina(env, me, cost))) return fail('too_tired', '기력이 부족해요. 빵을 먹거나 집에서 자요.', 409);
    await env.DB.batch(targets.map((x) =>
      env.DB.prepare('INSERT OR IGNORE INTO plots (village, gx, gy, item, growth, watered_day, planted_day) VALUES (?,?,?,NULL,0,0,0)')
        .bind(v, x.gx, x.gy)
    ));
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.till * targets.length, prog.skills.farming);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, applied: targets.length, tiles: targets, staminaCost: cost, xp,
      state: await buildState(env, fresh),
    });
  } else if (type === 'plant') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 심을 수 없어요.');
    const seedId = String(p.seed || '');
    const cropId = (ITEMS[seedId] || {}).seed;
    if (!cropId) return fail('unknown_seed', '그건 씨앗이 아니에요.');
    const plot = await env.DB.prepare('SELECT * FROM plots WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (!plot) return fail('not_tilled', '괭이로 밭을 먼저 갈아 주세요.');
    if (plot.item) return fail('plot_busy', '이미 자라고 있어요.');
    const has = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, seedId).first();
    if (!has || has.qty < 1) return fail('no_item', '가방에 그 씨앗이 없어요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, seedId),
      env.DB.prepare('UPDATE plots SET item = ?, growth = 0, watered_day = 0, planted_day = ? WHERE village = ? AND gx = ? AND gy = ?')
        .bind(cropId, (await ensureVillage(env, v)).day, v, t.gx, t.gy),
    ]);
    const progP = await readProgress(env, me.id);
    await gainFarmingXp(env, me.id, FARMING.xp.plant, progP.skills.farming);
  } else if (type === 'water') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 물을 줄 수 없어요.');
    const vill = await ensureVillage(env, v);
    const dir = dirOf(p);
    const prog = await readProgress(env, me.id);
    const farmLv = prog.skills.farming.level;
    const spec = toolSpec('water', prog.tools.water);
    const area = toolTiles(spec.shape, t.gx, t.gy, dir).filter((x) => farmGroundOk(x.gx, x.gy));
    const rows = await env.DB.prepare('SELECT * FROM plots WHERE village = ?').bind(v).all();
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
    const cost = staminaForTool('water', prog.tools.water, farmLv);
    if (!(await takeStamina(env, me, cost))) return fail('too_tired', '기력이 부족해요.', 409);
    await env.DB.batch(targets.map((x) =>
      env.DB.prepare('UPDATE plots SET watered_day = ? WHERE village = ? AND gx = ? AND gy = ?')
        .bind(vill.day, v, x.gx, x.gy)
    ));
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.water * targets.length, prog.skills.farming);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, applied: targets.length, tiles: targets, staminaCost: cost, xp,
      state: await buildState(env, fresh),
    });
  } else if (type === 'harvest') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 거둘 게 없어요.');
    const plot = await env.DB.prepare('SELECT * FROM plots WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (!plot || !plot.item) return fail('no_crop', '그 칸엔 자라는 게 없어요.');
    const crop = CROPS[plot.item];
    if (!crop) return fail('unknown_crop', '알 수 없는 작물이에요.');
    if (plot.growth < crop.growDays) {
      return fail('not_ready', `아직 자라는 중이에요. ${crop.growDays - plot.growth}일 더 걸려요.`);
    }
    if (!(await takeStamina(env, me, STAMINA_COST.harvest))) return fail('too_tired', '기력이 부족해요.', 409);
    const prog = await readProgress(env, me.id);
    const bonusChance = farmingBonusChance(prog.skills.farming.level);
    const bonus = bonusChance > 0 && Math.random() < bonusChance ? 1 : 0;
    const got = 1 + bonus;
    await env.DB.batch([
      env.DB.prepare('UPDATE plots SET item = NULL, growth = 0, watered_day = 0 WHERE village = ? AND gx = ? AND gy = ?')
        .bind(v, t.gx, t.gy),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
      ).bind(me.id, plot.item, got),
    ]);
    try {
      const vd = (await ensureVillage(env, v)).day;
      await recordCollectionStmt(env, me.id, plot.item, got, vd).run();
    } catch { /* 0006 전 */ }
    const xp = await gainFarmingXp(env, me.id, FARMING.xp.harvest, prog.skills.farming);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, harvested: { item: plot.item, name: crop.name, qty: got, bonus }, xp,
      state: await buildState(env, fresh),
    });
  } else if (type === 'clear') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 치울 게 없어요.');
    const ob = await env.DB.prepare('SELECT kind FROM obstacles WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (!ob) return fail('nothing', '여기엔 아무것도 없어요.');
    const reward = {
      weed: { item: 'fiber', qty: 1, cost: STAMINA_COST.weed },
      branch: { item: 'wood', qty: 1, cost: STAMINA_COST.weed },
      stone: { item: 'stone', qty: 1, cost: STAMINA_COST.mine },
      tree: { item: 'wood', qty: 3, cost: STAMINA_COST.chop },
    }[ob.kind];
    if (!reward) return fail('nothing', '치울 수 없는 것이에요.');
    if (!(await takeStamina(env, me, reward.cost))) return fail('too_tired', '기력이 부족해요.', 409);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM obstacles WHERE village = ? AND gx = ? AND gy = ?').bind(v, t.gx, t.gy),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
      ).bind(me.id, reward.item, reward.qty),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, cleared: { kind: ob.kind, item: reward.item, qty: reward.qty },
      state: await buildState(env, fresh),
    });
  } else if (type === 'ship') {
    const vill = await ensureVillage(env, v);
    const item = String(p.item || '');
    const meta = ITEMS[item];
    if (!meta) return fail('unknown_item', '그건 출하할 수 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그게 없어요.');
    const qty = Math.max(1, Math.min(inv.qty, Math.floor(Number(p.qty) || inv.qty)));
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - ? WHERE player = ? AND item = ?').bind(qty, me.id, item),
      env.DB.prepare('INSERT INTO shipments (village, player, day, item, qty, price) VALUES (?,?,?,?,?,?)')
        .bind(v, me.id, vill.day, item, qty, meta.price),
    ]);
  } else if (type === 'buy') {
    const item = String(p.item || '');
    if (!SHOP_STOCK.includes(item)) return fail('unknown_item', '그건 가게에서 팔지 않아요.');
    const price = ITEMS[item].price;
    const qty = Math.max(1, Math.min(9, Math.floor(Number(p.qty) || 1)));
    if (me.coins < price * qty) return fail('not_enough_coins', '동화가 모자라요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(price * qty, me.id),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + excluded.qty'
      ).bind(me.id, item, qty),
    ]);
  } else if (type === 'eat') {
    const item = String(p.item || '');
    const meta = ITEMS[item];
    if (!meta || !meta.stamina) return fail('unknown_item', '먹을 수 있는 게 아니에요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그게 없어요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, item),
      env.DB.prepare('UPDATE players SET stamina = MIN(?, stamina + ?) WHERE id = ?').bind(await maxStamina(env, v), meta.stamina, me.id),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, ate: { item, stamina: meta.stamina }, state: await buildState(env, fresh) });
  } else if (type === 'upgrade') {
    const tool = String(p.tool || '');
    if (!TOOL_KINDS.includes(tool)) return fail('unknown_tool', '그런 도구는 없어요.');
    const prog = await readProgress(env, me.id);
    const cur = Number(prog.tools[tool]) || 0;
    const list = TOOL_LEVELS[tool];
    if (cur >= list.length - 1) return fail('max_level', '이미 가장 좋은 도구예요.');
    const next = list[cur + 1];
    if (me.coins < next.coins) return fail('not_enough_coins', `동화가 ${next.coins - me.coins} 부족해요.`, 409);
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ? AND coins >= ?').bind(next.coins, me.id, next.coins),
      env.DB.prepare(
        'INSERT INTO tools (player, tool, level, updated) VALUES (?,?,?,?) ON CONFLICT(player,tool) DO UPDATE SET level = excluded.level, updated = excluded.updated'
      ).bind(me.id, tool, cur + 1, Date.now()),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true,
      upgraded: { tool, name: TOOL_NAMES[tool], from: cur, to: cur + 1, coins: next.coins, label: next.label },
      state: await buildState(env, fresh),
    });
  } else if (type === 'grant') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const coins = Math.max(0, Math.min(5000, Number(p.coins) || 0));
    if (coins) await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(coins, me.id).run();
    if (p.item && ITEMS[p.item]) await addItem(env, me.id, p.item, Math.max(1, Math.min(20, Number(p.qty) || 1)));
    if (p.stamina) await env.DB.prepare('UPDATE players SET stamina = 100 WHERE id = ?').bind(me.id).run();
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
    const res = await advanceDay(env, v);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: res.ok, day: res.day, state: await buildState(env, fresh) });
  } else {
    return fail('unknown_action', '없는 동작이에요.');
  }

  const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
  return json({ ok: true, state: await buildState(env, fresh) });
}

function hubFor(env, village) {
  return env.VILLAGE_HUB.get(env.VILLAGE_HUB.idFromName(village));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') return json({ ok: true, service: 'cozy-village', version: 'v17-village' });
    if (path === '/api/config') return json({ ok: true, config: publicConfig() });


    if (path === '/ws') {
      const me = await auth(env, Object.fromEntries(url.searchParams));
      if (!me) return fail('auth', '다시 입장해 주세요.', 401);
      return hubFor(env, me.village).fetch(request);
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
        const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
        return json({ ...data, state: data.ok ? await buildState(env, fresh) : undefined });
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
