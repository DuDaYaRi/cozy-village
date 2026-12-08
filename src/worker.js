// 포근한 마을 v9 — Cloudflare Worker (API + D1 + Durable Object)
// 픽셀 도트 2인 협동 농장 생활 게임. 공용 농장 하나를 둘이 함께 가꿉니다.
import {
  CROPS, ITEMS, SHOP_STOCK, START_ITEMS, START_COINS, STAMINA_COST,
  TILE, FARM, HOUSES, SPAWN, SPAWN2, initialObstacles, publicConfig, farmGroundOk, groundAt,
} from './world.js';
import { advanceDay, ensureVillage, harvestReport } from './day.js';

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

async function buildState(env, me) {
  const v = me.village;
  const vill = await ensureVillage(env, v);
  const day = vill.day;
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
  return {
    ok: true,
    village: { code: v, day },
    day,
    me: {
      id: me.id, name: me.name, character: me.character, shirt: me.shirt,
      coins: me.coins, stamina: me.stamina, slot: me.slot, x: me.x, y: me.y,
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

  if (type === 'till') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 밭을 만들 수 없어요.');
    const blocked = await env.DB.prepare('SELECT kind FROM obstacles WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (blocked) return fail('blocked', '먼저 이 자리를 치워야 해요.');
    const existing = await env.DB.prepare('SELECT item, growth FROM plots WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (existing) return fail('already_tilled', '이미 갈아 둔 밭이에요.');
    if (!(await takeStamina(env, me, STAMINA_COST.till))) return fail('too_tired', '기력이 부족해요. 빵을 먹거나 집에서 자요.', 409);
    await env.DB.prepare('INSERT INTO plots (village, gx, gy, item, growth, watered_day, planted_day) VALUES (?,?,?,NULL,0,0,0)')
      .bind(v, t.gx, t.gy).run();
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
  } else if (type === 'water') {
    const t = readTile(p);
    if (!t) return fail('bad_tile', '여기엔 물을 줄 수 없어요.');
    const vill = await ensureVillage(env, v);
    const plot = await env.DB.prepare('SELECT * FROM plots WHERE village = ? AND gx = ? AND gy = ?')
      .bind(v, t.gx, t.gy).first();
    if (!plot || !plot.item) return fail('no_crop', '그 칸엔 자라는 게 없어요.');
    if (plot.watered_day === vill.day) return fail('already_watered', '오늘은 이미 물을 줬어요.');
    if (!(await takeStamina(env, me, STAMINA_COST.water))) return fail('too_tired', '기력이 부족해요.', 409);
    await env.DB.prepare('UPDATE plots SET watered_day = ? WHERE village = ? AND gx = ? AND gy = ?')
      .bind(vill.day, v, t.gx, t.gy).run();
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
    await env.DB.batch([
      env.DB.prepare('UPDATE plots SET item = NULL, growth = 0, watered_day = 0 WHERE village = ? AND gx = ? AND gy = ?')
        .bind(v, t.gx, t.gy),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, plot.item),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, harvested: { item: plot.item, name: crop.name }, state: await buildState(env, fresh) });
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
      env.DB.prepare('UPDATE players SET stamina = MIN(100, stamina + ?) WHERE id = ?').bind(meta.stamina, me.id),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, ate: { item, stamina: meta.stamina }, state: await buildState(env, fresh) });
  } else if (type === 'grant') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const coins = Math.max(0, Math.min(5000, Number(p.coins) || 0));
    if (coins) await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(coins, me.id).run();
    if (p.item && ITEMS[p.item]) await addItem(env, me.id, p.item, Math.max(1, Math.min(20, Number(p.qty) || 1)));
    if (p.stamina) await env.DB.prepare('UPDATE players SET stamina = 100 WHERE id = ?').bind(me.id).run();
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/health') return json({ ok: true, service: 'cozy-village', version: 'v11-pixel' });
    if (path === '/api/config') return json({ ok: true, config: publicConfig() });

    const hubFor = (village) => env.VILLAGE_HUB.get(env.VILLAGE_HUB.idFromName(village));

    if (path === '/ws') {
      const me = await auth(env, Object.fromEntries(url.searchParams));
      if (!me) return fail('auth', '다시 입장해 주세요.', 401);
      return hubFor(me.village).fetch(request);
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
        const res = await hubFor(me.village).fetch('https://hub.internal/clock?v=' + encodeURIComponent(me.village));
        return new Response(res.body, {
          status: res.status,
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      }
      if (path === '/api/sleep' && request.method === 'POST') {
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(me.village).fetch(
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
        const res = await hubFor(me.village).fetch('https://hub.internal/setclock?' + q, { method: 'POST' });
        return json({ ok: true, clock: await res.json() });
      }
      if (path === '/api/debug/endday' && request.method === 'POST') {
        if (env.TEST_MODE !== '1') return fail('not_found', '없는 주소예요.', 404);
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(me.village).fetch('https://hub.internal/endday?v=' + encodeURIComponent(me.village), { method: 'POST' });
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
