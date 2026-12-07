// 포근한 마을 — Cloudflare Worker (API + D1 + Durable Object 실시간 동기화)
import {
  FURNITURE, COLLECT, CROPS, SEED_ITEMS, SPOTS, VILLAGERS, HOUSE_SPOTS, EXPAND_COST, START_COINS,
  heartsOf, levelOf, publicConfig, roomSize, TILE, LOFT_ROWS, WORLD, FARM, SLEEP_SPOT,
  dailySpawns, seasonLabel, rollShop, GIFTS_PER_DAY, POINTS_PER_HEART,
} from './game.js';
import {
  FARM_WORLD, FARM_SPOTS, FARM_GRID, FARM_BUILDINGS, FARM_PROPS, FARM_ANIMALS, FARM_ITEMS,
  ANIMAL_NAMES, animalHearts, publicFarmConfig,
} from './farm.js';
import { ensureDay, advanceDay } from './day.js';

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
  const dayInfo = await ensureDay(env, v);
  const day = dayInfo.day;
  const [players, houses, furniture, inv, aff, col, crops, disc, gifts, sleeps, invAll, fPlots, fBuilds, fProps, fAnimals] = await Promise.all([
    env.DB.prepare('SELECT id, name, character, color, coins, house_id FROM players WHERE village = ? ORDER BY created_at').bind(v).all(),
    env.DB.prepare('SELECT * FROM houses WHERE village = ? ORDER BY slot').bind(v).all(),
    env.DB.prepare('SELECT * FROM furniture WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT item, qty FROM inventory WHERE player = ? AND qty > 0').bind(me.id).all(),
    env.DB.prepare('SELECT villager, points, rewards FROM affinity WHERE player = ?').bind(me.id).all(),
    env.DB.prepare('SELECT spot, ts FROM collected_day WHERE player = ? AND day = ?').bind(me.id, day).all(),
    env.DB.prepare('SELECT player, plot, item, growth, watered_day FROM crops WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT item FROM discovered WHERE player = ?').bind(me.id).all(),
    env.DB.prepare('SELECT villager, n FROM gift_log WHERE player = ? AND day = ?').bind(me.id, day).all(),
    env.DB.prepare('SELECT player FROM sleeps WHERE village = ? AND day = ?').bind(v, day).all(),
    env.DB.prepare('SELECT item, qty FROM inventory WHERE player = ?').bind(me.id).all(),
    env.DB.prepare('SELECT * FROM farm_plots WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT * FROM farm_buildings WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT * FROM farm_props WHERE village = ?').bind(v).all(),
    env.DB.prepare('SELECT * FROM farm_animals WHERE village = ?').bind(v).all(),
  ]);
  const affinity = { dari: 0, momo: 0, bori: 0 };
  const rewards = { dari: 1, momo: 1, bori: 1 };
  for (const row of aff.results) {
    affinity[row.villager] = row.points;
    rewards[row.villager] = row.rewards || 1;
  }
  const farmScenes = {};
  for (const p of players.results) {
    farmScenes[p.id] = { plots: [], buildings: [], props: [], animals: [] };
  }
  for (const r of fPlots.results) {
    if (!farmScenes[r.player]) continue;
    const meta = r.item ? CROPS[r.item] : null;
    farmScenes[r.player].plots.push({
      gx: r.gx, gy: r.gy, tilled: !!r.tilled_day, watered: r.watered_day === day,
      item: r.item || null, growth: r.growth,
      ready: !!meta && r.growth >= meta.growDays,
      growDays: meta ? meta.growDays : 0,
    });
  }
  for (const b of fBuilds.results) {
    if (!farmScenes[b.owner]) continue;
    farmScenes[b.owner].buildings.push({ id: b.id, kind: b.kind, x: b.x, y: b.y, rot: b.rot });
  }
  for (const r of fProps.results) {
    if (!farmScenes[r.owner]) continue;
    farmScenes[r.owner].props.push({ id: r.id, item: r.item, x: r.x, y: r.y, rot: r.rot });
  }
  for (const a of fAnimals.results) {
    if (!farmScenes[a.owner]) continue;
    farmScenes[a.owner].animals.push({
      id: a.id, kind: a.kind, name: a.name, x: a.x, y: a.y,
      points: a.points, hearts: animalHearts(a.points),
      fed: a.fed_day === day, petted: a.petted_day === day,
      egg: a.egg_day === day ? { item: a.egg_kind, x: a.egg_x, y: a.egg_y } : null,
    });
  }

  return {
    ok: true,
    village: { code: v, day, season: dayInfo.season },
    day,
    season: dayInfo.season,
    me: {
      id: me.id, name: me.name, character: me.character, color: me.color,
      coins: me.coins, houseId: me.house_id,
    },
    players: players.results.map((p) => ({
      id: p.id, name: p.name, character: p.character, color: p.color,
      coins: p.coins, houseId: p.house_id,
    })),
    houses: houses.results.map((h) => ({ id: h.id, owner: h.owner, roof: h.roof, tier: h.tier, slot: h.slot })),
    furniture: furniture.results.map((f) => ({
      id: f.id, house: f.house, item: f.item, x: f.x, y: f.y, rot: f.rot, loft: f.loft,
    })),
    inventory: Object.fromEntries(inv.results.map((r) => [r.item, r.qty])),
    inventoryAll: Object.fromEntries(invAll.results.map((r) => [r.item, r.qty])),
    affinity,
    hearts: Object.fromEntries(Object.keys(affinity).map((k) => [k, heartsOf(affinity[k])])),
    rewards,
    collected: Object.fromEntries(col.results.map((r) => [r.spot, r.ts])),
    crops: crops.results.map((c) => ({
      player: c.player, plot: c.plot, item: c.item, growth: c.growth,
      watered: c.watered_day === day, ready: c.growth >= ((CROPS[c.item] || {}).growDays || 99),
      growDays: (CROPS[c.item] || {}).growDays || 0,
    })),
    spawns: dailySpawns(v, day),
    shop: dayInfo.shop,
    discovered: disc.results.map((d) => d.item),
    giftCounts: Object.fromEntries(gifts.results.map((g) => [g.villager, g.n])),
    sleeps: sleeps.results.map((s) => s.player),
    farm: FARM,
    farmConfig: publicFarmConfig(),
    farmScenes,
    sleepSpot: SLEEP_SPOT,
  };
}

function addItem(map, key, n = 1) {
  map[key] = (map[key] || 0) + n;
}

async function createVillage(env, body) {
  const name = String(body.name || '').trim().slice(0, 12);
  if (!name) return fail('name_required', '이름을 먼저 정해 주세요.');
  const character = body.character === 'girl' ? 'girl' : 'boy';
  const color = ['blue', 'peach', 'green', 'lilac'].includes(body.color) ? body.color : 'blue';

  let code = newCode();
  for (let i = 0; i < 6; i++) {
    const exists = await env.DB.prepare('SELECT code FROM villages WHERE code = ?').bind(code).first();
    if (!exists) break;
    code = newCode();
  }
  const now = Date.now();
  const pid = 'p_' + crypto.randomUUID().slice(0, 8);
  const token = crypto.randomUUID().replace(/-/g, '');
  const houseId = 'h_' + crypto.randomUUID().slice(0, 8);
  const shop = JSON.stringify(rollShop(code, 1));

  await env.DB.batch([
    env.DB.prepare('INSERT INTO villages (code, created_at) VALUES (?, ?)').bind(code, now),
    env.DB.prepare('INSERT INTO village_days (village, day, shop, created_at) VALUES (?,?,?,?)')
      .bind(code, 1, shop, now),
    env.DB.prepare(
      'INSERT INTO players (id, village, name, character, color, coins, house_id, token, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
    ).bind(pid, code, name, character, color, START_COINS, houseId, token, now),
    env.DB.prepare('INSERT INTO houses (id, village, owner, roof, tier, slot) VALUES (?,?,?,?,?,?)')
      .bind(houseId, code, pid, HOUSE_SPOTS[0].roof, 1, 0),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'f-rug', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'f-chair', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'seed-c-turnip', 2),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'o-fence', 2),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'o-planter', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'feed', 2),
  ]);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO discovered (player, item, ts) SELECT player, item, 0 FROM inventory WHERE player = ? AND qty > 0'
  ).bind(pid).run();
  const me = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(pid).first();
  return json({ ok: true, code, playerId: pid, token, state: await buildState(env, me) });
}

async function joinVillage(env, body) {
  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim().slice(0, 12);
  if (!name) return fail('name_required', '이름을 먼저 정해 주세요.');
  const village = await env.DB.prepare('SELECT * FROM villages WHERE code = ?').bind(code).first();
  if (!village) return fail('no_village', '그런 초대 코드는 없어요. 코드를 다시 확인해 주세요.');
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE village = ?').bind(code).first();
  if (count.n >= 2) return fail('village_full', '이 마을은 이미 두 사람이 살고 있어요.');

  const character = body.character === 'girl' ? 'girl' : 'boy';
  const color = ['blue', 'peach', 'green', 'lilac'].includes(body.color) ? body.color : 'peach';
  const slot = count.n; // 0 or 1
  const pid = 'p_' + crypto.randomUUID().slice(0, 8);
  const token = crypto.randomUUID().replace(/-/g, '');
  const houseId = 'h_' + crypto.randomUUID().slice(0, 8);
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO players (id, village, name, character, color, coins, house_id, token, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
    ).bind(pid, code, name, character, color, START_COINS, houseId, token, Date.now()),
    env.DB.prepare('INSERT INTO houses (id, village, owner, roof, tier, slot) VALUES (?,?,?,?,?,?)')
      .bind(houseId, code, pid, HOUSE_SPOTS[slot].roof, 1, slot),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'f-rug', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'f-chair', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'seed-c-turnip', 2),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'o-fence', 2),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'o-planter', 1),
    env.DB.prepare('INSERT INTO inventory (player, item, qty) VALUES (?,?,?)').bind(pid, 'feed', 2),
  ]);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO discovered (player, item, ts) SELECT player, item, 0 FROM inventory WHERE player = ? AND qty > 0'
  ).bind(pid).run();
  const me = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(pid).first();
  return json({ ok: true, code, playerId: pid, token, state: await buildState(env, me) });
}

function farmTile(p) {
  const gx = Math.floor(Number(p.gx));
  const gy = Math.floor(Number(p.gy));
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return null;
  if (gx < 0 || gy < 0 || gx >= FARM_GRID.cols || gy >= FARM_GRID.rows) return null;
  return { gx, gy };
}

// 같은 마을의 농장이면 친구 농장에도 물을 주고 쓰다듬을 수 있습니다.
function sameVillage(village, owner, meId) {
  if (!owner) return meId;
  return /^p_[A-Za-z0-9]+$/.test(String(owner)) ? String(owner) : meId;
}

function farmPoint(x, y, margin) {
  const nx = Number(x), ny = Number(y);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null;
  if (nx < margin || ny < margin + 40 || nx > FARM_WORLD.w - margin || ny > FARM_WORLD.h - 30) return null;
  return { x: nx, y: ny };
}

function insideField(x, y, pad = 0) {
  const w = FARM_GRID.cols * FARM_GRID.tile;
  const h = FARM_GRID.rows * FARM_GRID.tile;
  return x > FARM_SPOTS.field.x - pad && x < FARM_SPOTS.field.x + w + pad &&
    y > FARM_SPOTS.field.y - pad && y < FARM_SPOTS.field.y + h + pad;
}

function nearFarmHouse(x, y, pad = 0) {
  const h = FARM_SPOTS.house;
  return x > h.x - 190 - pad && x < h.x + 190 + pad && y > h.y - 340 - pad && y < h.y + 70 + pad;
}

function roomBounds(tier) {
  const { w, h } = roomSize(tier);
  // 방 바깥으로 살짝 나가는 배치를 막되, 가구 중심 기준 여유를 둡니다.
  return { minX: 24, maxX: w - 24, minY: 24, maxY: h - 24 };
}

async function discover(env, player, item) {
  await env.DB.prepare('INSERT OR IGNORE INTO discovered (player, item, ts) VALUES (?,?,?)')
    .bind(player, item, Date.now()).run();
}

async function doAction(env, me, body) {
  const type = body.type;
  const p = body.payload || {};
  const v = me.village;

  if (type === 'buy') {
    const dayInfo = await ensureDay(env, v);
    const seed = SEED_ITEMS[p.item];
    let price = 0;
    let dailySlot = null;
    if (seed) {
      price = seed.price;
      if (me.coins < price) return fail('not_enough_coins', '벨이 모자라요.');
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(price, me.id),
        env.DB.prepare(
          'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
        ).bind(me.id, p.item),
      ]);
    } else if (FARM_BUILDINGS[p.item] || FARM_PROPS[p.item] || FARM_ITEMS[p.item]) {
      // 농장 건물·야외 소품·닭 모이
      const fm = FARM_BUILDINGS[p.item] || FARM_PROPS[p.item] || FARM_ITEMS[p.item];
      price = fm.price || 0;
      if (!price) return fail('unknown_item', '그건 살 수 없어요.');
      if (me.coins < price) return fail('not_enough_coins', '벨이 모자라요.');
      await env.DB.batch([
        env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(price, me.id),
        env.DB.prepare(
          'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
        ).bind(me.id, p.item),
      ]);
    } else {
      const item = FURNITURE[p.item];
      if (!item) return fail('unknown_item', '그런 물건은 없어요.');
      price = item.price;
      if (p.daily) {
        const shop = dayInfo.shop;
        const idx = (shop.slots || []).findIndex((s) => s.item === p.item && s.stock > 0);
        if (idx < 0) return fail('sold_out', '오늘 것은 다 팔렸어요.');
        dailySlot = { shop, idx };
        price = shop.slots[idx].price;
      }
      if (me.coins < price) return fail('not_enough_coins', '벨이 모자라요.');
      const jobs = [
        env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(price, me.id),
        env.DB.prepare(
          'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
        ).bind(me.id, p.item),
        env.DB.prepare('INSERT OR IGNORE INTO discovered (player, item, ts) VALUES (?,?,?)').bind(me.id, p.item, Date.now()),
      ];
      if (dailySlot) {
        dailySlot.shop.slots[dailySlot.idx].stock -= 1;
        jobs.push(
          env.DB.prepare('UPDATE village_days SET shop = ? WHERE village = ? AND day = ?')
            .bind(JSON.stringify(dailySlot.shop), v, dayInfo.day)
        );
      }
      await env.DB.batch(jobs);
    }
  } else if (type === 'sell') {
    const c = COLLECT[p.item] || CROPS[p.item] || FARM_ITEMS[p.item];
    if (!c) return fail('unknown_item', '그건 팔 수 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가지고 있지 않아요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.item),
      env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(c.sell, me.id),
    ]);
  } else if (type === 'collect') {
    const dayInfo = await ensureDay(env, v);
    const spawn = dailySpawns(v, dayInfo.day).find((s) => s.id === p.spot);
    if (!spawn) return fail('unknown_spot', '그 자리에는 아무것도 없어요.');
    const row = await env.DB.prepare('SELECT ts FROM collected_day WHERE player = ? AND spot = ? AND day = ?')
      .bind(me.id, p.spot, dayInfo.day).first();
    if (row) return fail('cooldown', '오늘 것은 이미 주웠어요. 내일 다시 피어나요.');
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO collected_day (player, day, spot, ts) VALUES (?,?,?,?)')
        .bind(me.id, dayInfo.day, p.spot, Date.now()),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, spawn.item),
    ]);
    await discover(env, me.id, spawn.item);
    const pick = { item: spawn.item, name: (COLLECT[spawn.item] || {}).name || spawn.item };
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, picked: pick, state: await buildState(env, fresh) });
  } else if (type === 'plant') {
    const dayInfo = await ensureDay(env, v);
    const seed = SEED_ITEMS[p.seed];
    if (!seed) return fail('unknown_seed', '그런 씨앗은 없어요.');
    const plot = Math.floor(Number(p.plot));
    if (!(plot >= 0 && plot < FARM.cols * FARM.rows)) return fail('bad_plot', '그런 밭은 없어요.');
    const has = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.seed).first();
    if (!has || has.qty < 1) return fail('no_item', '가방에 그 씨앗이 없어요.');
    const existing = await env.DB.prepare('SELECT item FROM crops WHERE player = ? AND plot = ?').bind(me.id, plot).first();
    if (existing) return fail('plot_busy', '이미 자라고 있어요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.seed),
      env.DB.prepare('INSERT INTO crops (player, village, plot, item, growth, watered_day, planted_day) VALUES (?,?,?,?,?,?,?)')
        .bind(me.id, v, plot, seed.crop, 0, 0, dayInfo.day),
    ]);
  } else if (type === 'water') {
    const dayInfo = await ensureDay(env, v);
    const plot = Math.floor(Number(p.plot));
    const owner = p.player || me.id;
    const row = await env.DB.prepare('SELECT * FROM crops WHERE player = ? AND plot = ? AND village = ?')
      .bind(owner, plot, v).first();
    if (!row) return fail('no_crop', '그 밭에는 자라는 게 없어요.');
    if (row.watered_day === dayInfo.day) return fail('already_watered', '오늘은 이미 물을 줬어요.');
    await env.DB.prepare('UPDATE crops SET watered_day = ? WHERE player = ? AND plot = ?')
      .bind(dayInfo.day, owner, plot).run();
  } else if (type === 'harvest') {
    const dayInfo = await ensureDay(env, v);
    const plot = Math.floor(Number(p.plot));
    const row = await env.DB.prepare('SELECT * FROM crops WHERE player = ? AND plot = ? AND village = ?')
      .bind(me.id, plot, v).first();
    if (!row) return fail('no_crop', '그 밭에는 자라는 게 없어요.');
    const crop = CROPS[row.item];
    if (!crop) return fail('unknown_crop', '알 수 없는 작물이에요.');
    if (row.growth < crop.growDays) {
      return fail('not_ready', `아직 자라는 중이에요. ${crop.growDays - row.growth}일 더 기다려 주세요.`);
    }
    await env.DB.batch([
      env.DB.prepare('DELETE FROM crops WHERE player = ? AND plot = ?').bind(me.id, plot),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, row.item),
    ]);
    await discover(env, me.id, row.item);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true,
      harvested: { item: row.item, name: crop.name },
      state: await buildState(env, fresh),
    });
  } else if (type === 'place') {
    const item = FURNITURE[p.item];
    if (!item) return fail('unknown_item', '그런 가구는 없어요.');
    const house = await env.DB.prepare('SELECT * FROM houses WHERE id = ? AND village = ?').bind(me.house_id, v).first();
    if (!house) return fail('no_house', '내 집이 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그 가구가 없어요.');
    const b = roomBounds(house.tier);
    const x = Math.max(b.minX, Math.min(b.maxX, Number(p.x) || 0));
    const y = Math.max(b.minY, Math.min(b.maxY, Number(p.y) || 0));
    const rot = [0, 90, 180, 270].includes(Number(p.rot)) ? Number(p.rot) : 0;
    await env.DB.batch([
      env.DB.prepare('INSERT INTO furniture (id, village, house, item, x, y, rot, loft) VALUES (?,?,?,?,?,?,?,?)')
        .bind('fu_' + crypto.randomUUID().slice(0, 8), v, house.id, p.item, x, y, rot, y < LOFT_ROWS * TILE ? 1 : 0),
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.item),
    ]);
  } else if (type === 'move') {
    const f = await env.DB.prepare('SELECT * FROM furniture WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!f) return fail('no_furniture', '그 가구를 찾을 수 없어요.');
    if (f.house !== me.house_id) return fail('not_owner', '친구 집 가구는 옮길 수 없어요.');
    const house = await env.DB.prepare('SELECT tier FROM houses WHERE id = ?').bind(f.house).first();
    const b = roomBounds(house.tier);
    const x = Math.max(b.minX, Math.min(b.maxX, Number(p.x) || 0));
    const y = Math.max(b.minY, Math.min(b.maxY, Number(p.y) || 0));
    const rot = [0, 90, 180, 270].includes(Number(p.rot)) ? Number(p.rot) : f.rot;
    await env.DB.prepare('UPDATE furniture SET x = ?, y = ?, rot = ?, loft = ? WHERE id = ?')
      .bind(x, y, rot, y < LOFT_ROWS * TILE ? 1 : 0, f.id).run();
  } else if (type === 'remove') {
    const f = await env.DB.prepare('SELECT * FROM furniture WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!f) return fail('no_furniture', '그 가구를 찾을 수 없어요.');
    if (f.house !== me.house_id) return fail('not_owner', '친구 집 가구는 치울 수 없어요.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM furniture WHERE id = ?').bind(f.id),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, f.item),
    ]);
  } else if (type === 'expand') {
    const house = await env.DB.prepare('SELECT * FROM houses WHERE id = ? AND village = ?').bind(me.house_id, v).first();
    if (!house) return fail('no_house', '내 집이 없어요.');
    if (house.tier >= 2) return fail('already_expanded', '이미 넓은 집이에요.');
    if (me.coins < EXPAND_COST) return fail('not_enough_coins', `증축하려면 ${EXPAND_COST}벨이 필요해요.`);
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(EXPAND_COST, me.id),
      env.DB.prepare('UPDATE houses SET tier = 2 WHERE id = ?').bind(house.id),
    ]);
  } else if (type === 'gift') {
    const villager = VILLAGERS[p.villager];
    if (!villager) return fail('unknown_villager', '그런 주민은 없어요.');
    const item = (COLLECT[p.item] || CROPS[p.item] || FARM_ITEMS[p.item]) ? p.item : null;
    if (!item) return fail('unknown_item', '선물할 수 있는 게 아니에요.');
    const dayInfo = await ensureDay(env, v);
    const glog = await env.DB.prepare('SELECT n FROM gift_log WHERE player = ? AND villager = ? AND day = ?')
      .bind(me.id, p.villager, dayInfo.day).first();
    if (glog && glog.n >= GIFTS_PER_DAY) {
      return fail('gift_limit', `오늘은 ${villager.name}에게 선물을 ${GIFTS_PER_DAY}번까지 줄 수 있어요.`);
    }
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그게 없어요.');
    const gain = villager.likes.includes(item) ? 14 : villager.dislikes.includes(item) ? 4 : 8;
    const row = await env.DB.prepare('SELECT points, rewards FROM affinity WHERE player = ? AND villager = ?')
      .bind(me.id, p.villager).first();
    const before = row ? row.points : 0;
    const hadRewards = row ? row.rewards : 1;
    const after = Math.min(100, before + gain);
    const level = levelOf(after);
    const gained = { coins: 0, items: [], texts: [] };
    for (let lv = Math.max(1, hadRewards) + 1; lv <= level; lv++) {
      const r = villager.rewards[lv];
      if (!r) continue;
      if (r.coins) {
        gained.coins += r.coins;
        await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(r.coins, me.id).run();
      }
      for (const it of r.items || (r.item ? [r.item] : [])) {
        gained.items.push(it);
        await env.DB.prepare(
          'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
        ).bind(me.id, it).run();
      }
      if (r.text) gained.texts.push(r.text);
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, item),
      env.DB.prepare(
        'INSERT INTO affinity (player, villager, points, rewards) VALUES (?,?,?,?) ' +
          'ON CONFLICT(player,villager) DO UPDATE SET points = excluded.points, rewards = excluded.rewards'
      ).bind(me.id, p.villager, after, level),
      env.DB.prepare(
        'INSERT INTO gift_log (player, villager, day, n) VALUES (?,?,?,1) ' +
          'ON CONFLICT(player,villager,day) DO UPDATE SET n = n + 1'
      ).bind(me.id, p.villager, dayInfo.day),
    ]);
    const fresh = await env.DB.prepare('SELECT coins FROM players WHERE id = ?').bind(me.id).first();
    const state = await buildState(env, { ...me, coins: fresh.coins });
    return json({
      ok: true,
      gift: { villager: p.villager, item, gain, points: after, level, reward: gained },
      state,
    });
  } else if (type === 'till') {
    if (!farmTile(p)) return fail('bad_tile', '그 자리에는 밭을 만들 수 없어요.');
    const { gx, gy } = farmTile(p);
    const dayInfo = await ensureDay(env, v);
    const row = await env.DB.prepare('SELECT * FROM farm_plots WHERE player = ? AND gx = ? AND gy = ?')
      .bind(me.id, gx, gy).first();
    if (row && row.tilled_day) return fail('already_tilled', '이미 갈아 놓은 밭이에요.');
    await env.DB.prepare(
      'INSERT INTO farm_plots (player, village, gx, gy, tilled_day, watered_day, item, growth, planted_day) ' +
        'VALUES (?,?,?,?,?,0,NULL,0,?) ON CONFLICT(player,gx,gy) DO UPDATE SET tilled_day = excluded.tilled_day, item = NULL, growth = 0'
    ).bind(me.id, v, gx, gy, dayInfo.day, dayInfo.day).run();
  } else if (type === 'farmplant') {
    if (!farmTile(p)) return fail('bad_tile', '그 자리에는 심을 수 없어요.');
    const { gx, gy } = farmTile(p);
    const seed = SEED_ITEMS[p.seed];
    if (!seed) return fail('unknown_seed', '그런 씨앗은 없어요.');
    const dayInfo = await ensureDay(env, v);
    const row = await env.DB.prepare('SELECT * FROM farm_plots WHERE player = ? AND gx = ? AND gy = ?')
      .bind(me.id, gx, gy).first();
    if (!row || !row.tilled_day) return fail('not_tilled', '먼저 괭이로 밭을 갈아 주세요.');
    if (row.item) return fail('plot_busy', '이미 자라고 있어요.');
    const has = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.seed).first();
    if (!has || has.qty < 1) return fail('no_item', '가방에 그 씨앗이 없어요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.seed),
      env.DB.prepare('UPDATE farm_plots SET item = ?, growth = 0, watered_day = 0, planted_day = ? WHERE player = ? AND gx = ? AND gy = ?')
        .bind(seed.crop, dayInfo.day, me.id, gx, gy),
    ]);
  } else if (type === 'farmwater') {
    if (!farmTile(p)) return fail('bad_tile', '그 자리에는 물을 줄 수 없어요.');
    const { gx, gy } = farmTile(p);
    const owner = sameVillage(v, p.owner, me.id);
    if (!owner) return fail('bad_owner', '이 농장의 주인이 아니에요.');
    const row = await env.DB.prepare('SELECT * FROM farm_plots WHERE player = ? AND gx = ? AND gy = ?')
      .bind(owner, gx, gy).first();
    if (!row || !row.item) return fail('no_crop', '그 칸에는 자라는 게 없어요.');
    const dayInfo = await ensureDay(env, v);
    if (row.watered_day === dayInfo.day) return fail('already_watered', '오늘은 이미 물을 줬어요.');
    await env.DB.prepare('UPDATE farm_plots SET watered_day = ? WHERE player = ? AND gx = ? AND gy = ?')
      .bind(dayInfo.day, owner, gx, gy).run();
  } else if (type === 'farmharvest') {
    if (!farmTile(p)) return fail('bad_tile', '그 자리에는 거둘 게 없어요.');
    const { gx, gy } = farmTile(p);
    const dayInfo = await ensureDay(env, v);
    const row = await env.DB.prepare('SELECT * FROM farm_plots WHERE player = ? AND gx = ? AND gy = ?')
      .bind(me.id, gx, gy).first();
    if (!row || !row.item) return fail('no_crop', '그 칸에는 자라는 게 없어요.');
    const crop = CROPS[row.item];
    if (!crop) return fail('unknown_crop', '알 수 없는 작물이에요.');
    if (row.growth < crop.growDays) return fail('not_ready', `아직 자라는 중이에요. ${crop.growDays - row.growth}일 더 기다려 주세요.`);
    await env.DB.batch([
      env.DB.prepare('UPDATE farm_plots SET item = NULL, growth = 0, watered_day = 0 WHERE player = ? AND gx = ? AND gy = ?')
        .bind(me.id, gx, gy),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, row.item),
    ]);
    await discover(env, me.id, row.item);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, harvested: { item: row.item, name: crop.name }, state: await buildState(env, fresh) });
  } else if (type === 'build') {
    const meta = FARM_BUILDINGS[p.item];
    if (!meta) return fail('unknown_item', '그런 건물은 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그 건물이 없어요.');
    const pt = farmPoint(p.x, p.y, 80);
    if (!pt) return fail('bad_spot', '마당 안에만 지을 수 있어요.');
    if (insideField(pt.x, pt.y, 24)) return fail('bad_spot', '밭 위에는 지을 수 없어요.');
    if (nearFarmHouse(pt.x, pt.y, 210)) return fail('bad_spot', '집과 조금 떨어뜨려 주세요.');
    const near = await env.DB.prepare('SELECT COUNT(*) AS n FROM farm_buildings WHERE owner = ? AND ABS(x - ?) < 110 AND ABS(y - ?) < 100')
      .bind(me.id, pt.x, pt.y).first();
    if (near && near.n > 0) return fail('bad_spot', '다른 건물과 너무 가까워요.');
    const dayInfo = await ensureDay(env, v);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO farm_buildings (id, village, owner, kind, x, y, rot, built_day) VALUES (?,?,?,?,?,?,0,?)')
        .bind('fb_' + crypto.randomUUID().slice(0, 8), v, me.id, p.item, pt.x, pt.y, dayInfo.day),
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.item),
    ]);
  } else if (type === 'prop') {
    const meta = FARM_PROPS[p.item];
    if (!meta) return fail('unknown_item', '그런 소품은 없어요.');
    const inv = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, p.item).first();
    if (!inv || inv.qty < 1) return fail('no_item', '가방에 그 소품이 없어요.');
    const pt = farmPoint(p.x, p.y, 30);
    if (!pt) return fail('bad_spot', '마당 안에만 놓을 수 있어요.');
    const rot = [0, 90, 180, 270].includes(Number(p.rot)) ? Number(p.rot) : 0;
    await env.DB.batch([
      env.DB.prepare('INSERT INTO farm_props (id, village, owner, item, x, y, rot) VALUES (?,?,?,?,?,?,?)')
        .bind('fp_' + crypto.randomUUID().slice(0, 8), v, me.id, p.item, pt.x, pt.y, rot),
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, p.item),
    ]);
  } else if (type === 'propmove') {
    const row = await env.DB.prepare('SELECT * FROM farm_props WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!row) return fail('no_prop', '그 소품을 찾을 수 없어요.');
    if (row.owner !== me.id) return fail('not_owner', '내 농장 소품만 옮길 수 있어요.');
    const pt = farmPoint(p.x, p.y, 30);
    if (!pt) return fail('bad_spot', '마당 안에만 놓을 수 있어요.');
    const rot = [0, 90, 180, 270].includes(Number(p.rot)) ? Number(p.rot) : row.rot;
    await env.DB.prepare('UPDATE farm_props SET x = ?, y = ?, rot = ? WHERE id = ?').bind(pt.x, pt.y, rot, row.id).run();
  } else if (type === 'propremove') {
    const row = await env.DB.prepare('SELECT * FROM farm_props WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!row) return fail('no_prop', '그 소품을 찾을 수 없어요.');
    if (row.owner !== me.id) return fail('not_owner', '내 농장 소품만 치울 수 있어요.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM farm_props WHERE id = ?').bind(row.id),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, row.item),
    ]);
  } else if (type === 'adopt') {
    const meta = FARM_ANIMALS[p.kind || 'hen'];
    if (!meta) return fail('unknown_animal', '그런 동물은 없어요.');
    const coop = await env.DB.prepare("SELECT * FROM farm_buildings WHERE owner = ? AND kind = 'b-coop' ORDER BY built_day").bind(me.id).all();
    if (!coop.results.length) return fail('no_coop', '먼저 마당에 닭장을 지어 주세요.');
    const cap = coop.results.reduce((n, b) => n + (FARM_BUILDINGS[b.kind]?.animalCap || 0), 0);
    const have = await env.DB.prepare('SELECT COUNT(*) AS n FROM farm_animals WHERE owner = ?').bind(me.id).first();
    if (have.n >= cap) return fail('no_room', `닭장에는 ${cap}마리까지 살 수 있어요.`);
    if (me.coins < meta.price) return fail('not_enough_coins', '벨이 모자라요.');
    const dayInfo = await ensureDay(env, v);
    const b = coop.results[0];
    const list = await env.DB.prepare('SELECT name FROM farm_animals WHERE village = ?').bind(v).all();
    const taken = new Set(list.results.map((r) => r.name));
    const name = ANIMAL_NAMES.find((n) => !taken.has(n)) || `닭${taken.size + 1}`;
    await env.DB.batch([
      env.DB.prepare('UPDATE players SET coins = coins - ? WHERE id = ?').bind(meta.price, me.id),
      env.DB.prepare(
        'INSERT INTO farm_animals (id, village, owner, kind, name, x, y, points, adopted_day) VALUES (?,?,?,?,?,?,?,0,?)'
      ).bind('fa_' + crypto.randomUUID().slice(0, 8), v, me.id, meta.kind, name,
        b.x + 46 + Math.random() * 30, b.y + 24 + Math.random() * 20, dayInfo.day),
    ]);
  } else if (type === 'pet') {
    const a = await env.DB.prepare('SELECT * FROM farm_animals WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!a) return fail('no_animal', '그 닭을 찾을 수 없어요.');
    const dayInfo = await ensureDay(env, v);
    if (a.petted_day === dayInfo.day) return fail('already_petted', '오늘은 이미 쓰다듬었어요.');
    const points = Math.min(100, a.points + 10);
    await env.DB.prepare('UPDATE farm_animals SET points = ?, petted_day = ? WHERE id = ?')
      .bind(points, dayInfo.day, a.id).run();
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, pet: { name: a.name, hearts: animalHearts(points) },
      state: await buildState(env, fresh),
    });
  } else if (type === 'feed') {
    const a = await env.DB.prepare('SELECT * FROM farm_animals WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!a) return fail('no_animal', '그 닭을 찾을 수 없어요.');
    const dayInfo = await ensureDay(env, v);
    if (a.fed_day === dayInfo.day) return fail('already_fed', '오늘은 이미 밥을 줬어요.');
    const has = await env.DB.prepare('SELECT qty FROM inventory WHERE player = ? AND item = ?').bind(me.id, 'feed').first();
    if (!has || has.qty < 1) return fail('no_feed', '닭 모이가 없어요. 가판대에서 살 수 있어요.');
    const points = Math.min(100, a.points + 12);
    await env.DB.batch([
      env.DB.prepare('UPDATE inventory SET qty = qty - 1 WHERE player = ? AND item = ?').bind(me.id, 'feed'),
      env.DB.prepare('UPDATE farm_animals SET points = ?, fed_day = ? WHERE id = ?')
        .bind(points, dayInfo.day, a.id),
    ]);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, fed: { name: a.name }, state: await buildState(env, fresh) });
  } else if (type === 'egg') {
    const a = await env.DB.prepare('SELECT * FROM farm_animals WHERE id = ? AND village = ?').bind(p.id, v).first();
    if (!a) return fail('no_animal', '그 닭을 찾을 수 없어요.');
    if (a.owner !== me.id) return fail('not_owner', '내 농장 달걀만 거둘 수 있어요.');
    const dayInfo = await ensureDay(env, v);
    if (a.egg_day !== dayInfo.day) return fail('no_egg', '아직 낳은 달걀이 없어요.');
    await env.DB.batch([
      env.DB.prepare('UPDATE farm_animals SET egg_day = 0 WHERE id = ?').bind(a.id),
      env.DB.prepare(
        'INSERT INTO inventory (player, item, qty) VALUES (?,?,1) ON CONFLICT(player,item) DO UPDATE SET qty = qty + 1'
      ).bind(me.id, a.egg_kind),
    ]);
    await discover(env, me.id, a.egg_kind);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({
      ok: true, egg: { item: a.egg_kind, name: FARM_ITEMS[a.egg_kind]?.name || '달걀', golden: a.egg_kind === 'p-golden-egg' },
      state: await buildState(env, fresh),
    });
  } else if (type === 'grant') {
    // 로컬 테스트 전용 (TEST_MODE=1 일 때만 열립니다)
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const n = Math.max(0, Math.min(5000, Number(p.coins) || 0));
    await env.DB.prepare('UPDATE players SET coins = coins + ? WHERE id = ?').bind(n, me.id).run();
  } else if (type === 'grantseed') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const seed = SEED_ITEMS[p.seed];
    if (!seed) return fail('unknown_seed', '그런 씨앗은 없어요.');
    await env.DB.prepare(
      'INSERT INTO inventory (player, item, qty) VALUES (?,?,?) ON CONFLICT(player,item) DO UPDATE SET qty = qty + ?'
    ).bind(me.id, p.seed, Math.max(1, Math.min(9, Number(p.n) || 1)), Math.max(1, Math.min(9, Number(p.n) || 1))).run();
  } else if (type === 'endday') {
    if (env.TEST_MODE !== '1') return fail('not_found', '없는 동작이에요.', 404);
    const dayInfo = await ensureDay(env, v);
    const res = await advanceDay(env, v, dayInfo.day);
    const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
    return json({ ok: true, day: res.day, state: await buildState(env, fresh) });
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

    if (path === '/health') return json({ ok: true, service: 'cozy-village' });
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
        try {
          body = await request.json();
        } catch {
          body = {};
        }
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
        const res = await hubFor(me.village).fetch('https://hub.internal/clock');
        return new Response(res.body, { status: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
      if (path === '/api/sleep' && request.method === 'POST') {
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const res = await hubFor(me.village).fetch('https://hub.internal/sleep?p=' + encodeURIComponent(me.id), { method: 'POST' });
        const data = await res.json();
        const fresh = await env.DB.prepare('SELECT * FROM players WHERE id = ?').bind(me.id).first();
        return json({ ...data, state: data.ok ? await buildState(env, fresh) : undefined });
      }
      if (path === '/api/debug/clock' && request.method === 'POST') {
        if (env.TEST_MODE !== '1') return fail('not_found', '없는 주소예요.', 404);
        const me = await auth(env, body);
        if (!me) return fail('auth', '다시 입장해 주세요.', 401);
        const q = new URLSearchParams();
        if (body.minute != null) q.set('m', String(body.minute));
        if (body.day != null) q.set('d', String(body.day));
        const res = await hubFor(me.village).fetch('https://hub.internal/setclock?' + q, { method: 'POST' });
        const data = await res.json();
        return json({ ok: true, clock: data });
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
