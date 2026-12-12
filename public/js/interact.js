// 포근한 마을 — 상호작용: 도구 사용 · 서버 동작 요청 · 대화
import { $, CLK, G, T, swingOf } from './core.js';
import { CFG, OBS, PLOT_MAP, S, applyState, predict } from './state.js';
import { api, clockMinute, notifyPeers, refreshStateSoon, sendBonus } from './net.js';
import { sfx } from './audio.js';
import { penAt, isMap, jarSlotAt, key, sceneGround, sceneOfPeer, solidAt, targetTile, tileOfFeet } from './map.js';
import { swingProgress } from './actors.js';
import { dropGhost, hitFeel, impactFx, spawnGhost } from './fx.js';
import { areaShape, areaTiles } from './tools.js';
import { enterHouse, leaveHouse, trySleep } from './days.js';
import { openBin, openSeedPicker, openShop } from './modals.js';
import { pickupPopup, renderHUD, toast } from './hud.js';
import { doPart, endScene, npcPart, sceneOpen, setFace, spotPart, villagerVisible } from './story.js';
import { FISHING, endingOpen, fishingPress, heartsText, onHeart, openRanch, openBoard, openHall, openJar, startFishing } from './life.js';
import { pickHeartLine } from './talk.js';

// ── 상호작용 ────────────────────────────────────────────
export function modalOpen() { return !$('#modal').hidden || !$('#morning').hidden || endingOpen() || sceneOpen(); }

export function nearPoint(px, py, r = 26) {
  return Math.hypot(G.player.x - px, G.player.y - py) < r;
}

/** v21 — 서버가 동시 작업을 판정할 때 쓰는 내 실시간 위치·장면. */
export function hereNow() {
  return { x: Math.round(G.player.x), y: Math.round(G.player.y), scene: G.scene };
}

/** v21 — 협동 보너스가 났을 때 양쪽에 보여 줄 피드백. */
export function coopFeedback(res) {
  const c = res && res.coop;
  if (!c) return;
  if (c.kind === 'water') toast(c.extra ? `친구와 함께라 ${c.extra}칸을 더 물을 줬어요` : '친구와 함께 물을 줬어요', 1900);
  else if (c.kind === 'harvest') toast('함께 일해서 보너스 수확 확률이 올랐어요', 1900);
  else toast(`친구와 함께라 기력이 ${Math.max(1, c.save || 1)} 덜 들었어요`, 1900);
  sendBonus(c.kind);
  (G.coopFx || (G.coopFx = [])).push({ x: G.player.x, y: G.player.y - 30, at: performance.now(), kind: c.kind });
}

/** v21 — 같은 장면에서 가장 가까운 친구(기본 72px). 없으면 null. */
export function nearbyPeer(max = 72) {
  let best = null, bd = max;
  for (const p of G.peers.values()) {
    if (sceneOfPeer(p) !== G.scene) continue;
    const px = Number.isFinite(p.rx) ? p.rx : p.x;
    const py = Number.isFinite(p.ry) ? p.ry : p.y;
    const d = Math.hypot(px - G.player.x, py - G.player.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

export function npcNear() {
  if (G.scene !== 'village') return null;
  let best = null, bd = 34;
  for (const n of G.npcs) {
    if (!villagerVisible(n.id)) continue;   // v19 — 등장 이벤트 전 주민(콩이)은 없는 것처럼
    const d = Math.hypot(G.player.x - n.x, G.player.y - n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

export function houseDoorNear() {
  if (G.scene === 'farm') {
    for (const h of CFG.houses) {
      const px = h.doorX * T + 8, py = (h.y + h.h) * T + 6;
      if (nearPoint(px, py, 24)) return { type: 'house', slot: h.slot };
    }
  } else if (G.scene === 'village') {
    const sp = CFG.shop;
    if (nearPoint(sp.doorX * T + 8, (sp.y + sp.h) * T + 6, 26)) return { type: 'shop' };
    const hl = CFG.hall;
    if (nearPoint(hl.doorX * T + 8, (hl.y + hl.h) * T + 6, 26)) return { type: 'hall' };
  }
  return null;
}

export function binNear() {
  if (G.scene !== 'farm') return false;
  return nearPoint(CFG.bin.x * T + 8, (CFG.bin.y + 1) * T, 26);
}

export function boardNear() {
  if (G.scene !== 'village') return false;
  const b = CFG.board;
  return nearPoint((b.x + (b.w || 2) / 2) * T, (b.y + 1) * T + 10, 28);
}

/** v20 2단계 — 벤치·분수, v23 — 모닥불·돗자리 (서버와 같은 표: CFG.restGain/restAnchor).
 *  여러 자리가 겹쳐 있으면 **가장 가까운** 자리를 고릅니다(모닥불 앞에서 벤치로 처리되지 않게). */
export function restSpotNear() {
  if (G.scene !== 'village') return null;
  const objs = (CFG.maps.village && CFG.maps.village.objects) || [];
  const gain = CFG.restGain || { bench: 18, fountain: 30 };
  const anchor = CFG.restAnchor || { bench: [16, 8], fountain: [24, 24] };
  const reachOf = CFG.restReach || { bench: 30, fountain: 42 };
  let best = null, bestD = 1e9;
  for (const o of objs) {
    if (!gain[o.type]) continue;
    const off = anchor[o.type] || [8, 8];
    const cx = o.x * T + off[0], cy = o.y * T + off[1];
    const reach = reachOf[o.type] || 30;
    const d = Math.hypot(G.player.x - cx, G.player.y - cy);
    if (d > reach || d >= bestD) continue;
    best = o; bestD = d;
  }
  return best;
}

/** 벤치·분수·모닥불·돗자리에서 쉬기 — 같은 자리는 하루 한 번, 서버가 기억합니다. */
export function restHere(spot) {
  action('rest', { x: Math.round(G.player.x), y: Math.round(G.player.y) }).then((res) => {
    if (!res?.rest) return;
    const kind = res.rest.kind;
    const where = kind === 'fountain' ? '분수 곁에서 기운을 차렸어요'
      : kind === 'campfire' ? (res.rest.evening ? '저녁 모닥불을 쬐며 손을 녹였어요' : '모닥불 곁에 앉아 불을 쬐었어요')
        : kind === 'picnic' ? '돗자리에 누워 풀냄새를 맡았어요'
          : '벤치에 앉아 잠깐 쉬었어요';
    toast(`${where} · 기력 +${res.rest.gain}`, 2000);
  });
  sfx('ui');
}

/** 바라보는 앞 칸이 절임통이면 칸 번호 */
export function jarAhead() {
  if (G.scene !== 'farm') return -1;
  const tg = targetTile();
  return jarSlotAt(tg.gx, tg.gy);
}

/** 바라보는 쪽 1~3칸 안의 물 칸 (낚시 찌가 떨어질 자리) */
export function waterAhead() {
  if (G.scene !== 'village') return null;
  const f = tileOfFeet();
  const d = G.player.dir;
  const dx = d === 'left' ? -1 : d === 'right' ? 1 : 0, dy = d === 'up' ? -1 : d === 'down' ? 1 : 0;
  const g = sceneGround();
  for (let i = 1; i <= 3; i++) {
    const gx = f.gx + dx * i, gy = f.gy + dy * i;
    const c = g[gy] && g[gy][gx];
    if (c === '~') return { gx: gx + dx, gy: gy + dy, near: { gx, gy } };
    if (c !== 's' && c !== 'B' && c !== ':' && c !== '*' && i === 1 && c !== '.' && c !== ',' && c !== ';') return null;
  }
  return null;
}

export function targetActionInfo() {
  if (G.scene !== 'farm') return null;
  const tg = targetTile();
  const k = key(tg.gx, tg.gy);
  if (OBS.has(k)) return { kind: 'obstacle', type: OBS.get(k), gx: tg.gx, gy: tg.gy };
  const plot = PLOT_MAP.get(k);
  if (plot) {
    if (plot.ready) return { kind: 'harvest', plot };
    if (plot.item) return { kind: 'water', plot };
    return { kind: 'plant', plot };
  }
  if (G.tool === 'hoe' && inFarmTile(tg.gx, tg.gy) && !solidAt(tg.gx, tg.gy)) return { kind: 'till', gx: tg.gx, gy: tg.gy };
  return null;
}

export function inFarmTile(gx, gy) {
  const f = CFG.farm;
  return gx >= f.x1 && gx <= f.x2 && gy >= f.y1 && gy <= f.y2;
}

export function setTool(tool) {
  G.tool = tool;
  if (localStorage.getItem('cozy-v6-tool') !== tool) localStorage.setItem('cozy-v6-tool', tool);
  renderHUD();
}

export function currentSeedList() {
  const out = [];
  for (const [id, meta] of Object.entries(CFG.items)) {
    if (meta.seed && (S?.inventory?.[id] || 0) > 0) out.push(id);
  }
  return out;
}

export function startSwing(tool) {
  const spec = swingOf(tool);
  G.swingDur = spec.dur;
  G.swing = spec.dur;
  G.swingTool = tool;
  G.swingDir = G.player.dir;
  G.swingCount = (G.swingCount || 0) + 1;
  sfx('swing');
}

/**
 * 스윙을 시작하고, 타격 지점에 닿는 순간 fn(타격음·파편·히트스톱)을 부릅니다. 돌려주는 값은 타격까지 남은 초.
 * v19 — 아이템 획득(가방 +1·팝업·획득음)과 서버 요청은 이 함수 밖에서 **입력 즉시** 합니다.
 */
export function swingThen(tool, fn) {
  if (G.pending) { const old = G.pending; G.pending = null; try { old.fn(); } catch { /* noop */ } }
  startSwing(tool);
  const spec = swingOf(tool);
  const hold = spec.dur * spec.hit;
  G.pending = { at: performance.now() + hold * 1000, fn };
  return hold;
}

/** v19 — 획득 연출 계측용: 입력 → 팝업까지 걸린 ms 를 남깁니다(window.__game.lastPickup). */
function markPickup(t0) { G.lastPickupMs = performance.now() - t0; }

export function frontTiles() {
  const tg = targetTile();
  const shape = (G.tool === 'hoe' || G.tool === 'water') ? areaShape(G.tool) : 'single';
  return areaTiles(shape, tg.gx, tg.gy, G.player.dir);
}

// 장애물마다 알맞은 도구 · 떨어지는 것 · 기력 (서버 src/worker.js 의 CLEAR_RULES 와 같은 값)
const OBSTACLE_RULES = {
  weed: { tool: 'scythe', item: 'fiber', qty: 1, cost: 'weed', fx: 'leaf', sfx: 'scythe' },
  branch: { tool: 'scythe', item: 'wood', qty: 1, cost: 'weed', fx: 'leaf', sfx: 'scythe' },
  stone: { tool: 'pickaxe', item: 'stone', qty: 1, cost: 'mine', fx: 'stone', sfx: 'pick' },
  tree: { tool: 'axe', item: 'wood', qty: 3, cost: 'chop', fx: 'wood', sfx: 'chop' },
  // v20 2단계 — 묘목(도끼·나뭇가지 2)과 산딸기 덤불(맨손·기력 회복 열매). 서버 CLEAR_RULES 와 같은 값
  sapling: { tool: 'axe', item: 'wood', qty: 2, cost: 'sapling', fx: 'wood', sfx: 'chop' },
  berry: { tool: 'hand', item: 'berry', qty: 1, cost: 'weed', fx: 'leaf', sfx: 'scythe' },
};

/** 기력이 모자라면 알리고 false. 길게 누르고 있던 연속 사용도 멈춥니다. */
function enoughStamina(cost) {
  if ((S.me.stamina || 0) >= cost) return true;
  G.useHeld = false;
  sfx('error');
  toast('기력이 부족해요. 빵을 먹거나 집에서 자요');
  return false;
}

/**
 * 스윙 중에 누른 입력은 버리지 않고 한 번 기억해 두었다가, 스윙이 타격을 지나면 바로 이어 씁니다.
 * 버튼·스페이스를 누르고 있으면 스윙이 끝날 때마다 계속 씁니다. (main.js 루프에서 매 프레임 부릅니다)
 */
export const SWING_CHAIN_AT = 0.62;
export function tickToolInput() {
  if (!S || G.sleeping || modalOpen()) { G.queuedUse = false; return; }
  // 낚시는 누를 때마다 한 단계씩(던지기 → 입질 → 릴) — 길게 누르기·입력 기억으로 다음 단계가 저절로 눌리지 않게
  if (FISHING.phase) { G.queuedUse = false; return; }
  const free = G.swing <= 0 || swingProgress() >= SWING_CHAIN_AT;
  if (!free) return;
  if (G.queuedUse) { G.queuedUse = false; useTool(); return; }
  // v18 ④ — 누르고 있을 때도 연타와 같은 지점(SWING_CHAIN_AT)에서 이어 씁니다. v17 은 스윙이 완전히 끝나야 다음을 써서
  // 꾹 누르기가 연타보다 느렸습니다(괭이 440ms vs 273ms).
  if (G.useHeld) useTool();
}

export async function useTool() {
  if (!S || G.sleeping || modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  if (G.swing > 0 && swingProgress() < SWING_CHAIN_AT) { G.queuedUse = true; return; }
  const tool = G.tool;
  const tg = targetTile();
  const k = key(tg.gx, tg.gy);

  // 0) 낚싯대 — 마을 강가에서만
  if (tool === 'rod') {
    G.useHeld = false;
    if (G.scene !== 'village') { toast('낚시는 마을 강가에서 해요'); sfx('error'); return; }
    const w = waterAhead();
    if (!w) { toast('강을 바라보고 서서 낚싯대를 던져요'); sfx('error'); return; }
    startFishing(w);
    return;
  }

  // 1) 장애물 — 들고 있는 도구와 상관없이 알맞은 도구로 바로 칩니다.
  if (G.scene === 'farm' && OBS.has(k)) {
    const kind = OBS.get(k);
    const rule = OBSTACLE_RULES[kind];
    if (!rule) return;
    const cost = (CFG.staminaCost || {})[rule.cost] || 0;
    if (!enoughStamina(cost)) return;
    const t0 = performance.now();
    // 타격 순간: 타격음 · 파편 · 히트스톱 (모션에 맞춰)
    const hold = swingThen(rule.tool, () => {
      sfx(rule.sfx);
      impactFx([tg], rule.fx);
      hitFeel(kind === 'stone' || kind === 'tree' ? 2 : 1);   // v18 ⑤ 히트스톱·흔들림·진동
    });
    // v19 입력 즉시: 가방 +N · 기력 차감 · 획득 팝업·소리 · 서버 요청. 장애물 그림은 타격 때까지 잔상으로 서 있다가 쓰러집니다.
    predict((s) => {
      s.obstacles = s.obstacles.filter((o) => !(o.gx === tg.gx && o.gy === tg.gy));
      s.inventory[rule.item] = (s.inventory[rule.item] || 0) + rule.qty;
      s.me.stamina = Math.max(0, s.me.stamina - cost);
    });
    spawnGhost(kind, tg.gx, tg.gy, hold);
    pickupPopup(rule.item, rule.qty, tg);
    sfx('pickup');
    markPickup(t0);
    action('clear', { ...hereNow(), gx: tg.gx, gy: tg.gy, tool: rule.tool }, {
      undo: (s, res) => {
        s.inventory[rule.item] = Math.max(0, (s.inventory[rule.item] || 0) - rule.qty);
        if (res.error !== 'too_tired') s.me.stamina += cost;
        dropGhost(tg.gx, tg.gy);
        // 친구가 먼저 치운 경우가 아니면 장애물을 다시 세웁니다(곧 오는 서버 상태가 최종 판정).
        if (res.error !== 'nothing' && !s.obstacles.some((o) => o.gx === tg.gx && o.gy === tg.gy)) s.obstacles.push({ gx: tg.gx, gy: tg.gy, kind });
      },
    }).then(coopFeedback);
    return;
  }

  // 2) 밭
  if (G.scene === 'farm') {
    const plot = PLOT_MAP.get(k);
    if (plot) {
      // 다 자란 작물은 어떤 도구를 들고 있어도 손으로 거둡니다.
      if (plot.ready) {
        const cost = (CFG.staminaCost || {}).harvest || 0;
        if (!enoughStamina(cost)) return;
        const crop = plot.item;
        const before = { ...plot };
        const t0 = performance.now();
        const hold = swingThen('hand', () => impactFx([tg], 'harvest'));
        // v19 입력 즉시: 가방 +1 · 팝업 · 획득음 · 서버 요청. 작물 그림은 손이 닿는 순간까지 그대로 둡니다.
        predict((s) => {
          const pl = s.plots.find((x) => x.gx === tg.gx && x.gy === tg.gy);
          if (pl) Object.assign(pl, { item: null, growth: 0, ready: false, watered: false, growDays: 0 });
          s.inventory[crop] = (s.inventory[crop] || 0) + 1;
          s.me.stamina = Math.max(0, s.me.stamina - cost);
        });
        const until = performance.now() + hold * 1000;
        G.cropHold = (G.cropHold || []).filter((h) => h.until > performance.now()).concat({ gx: tg.gx, gy: tg.gy, item: crop, until });
        pickupPopup(crop, 1, tg);
        sfx('harvest');
        markPickup(t0);
        action('harvest', { ...hereNow(), gx: tg.gx, gy: tg.gy }, {
          undo: (s, res) => {
            s.inventory[crop] = Math.max(0, (s.inventory[crop] || 0) - 1);
            if (res.error !== 'too_tired') s.me.stamina += cost;
            G.cropHold = (G.cropHold || []).filter((h) => !(h.gx === tg.gx && h.gy === tg.gy));
            const pl = s.plots.find((x) => x.gx === tg.gx && x.gy === tg.gy);
            if (pl && !pl.item && res.error !== 'no_crop') Object.assign(pl, before);
          },
        }).then((res) => {
          if (res?.harvested?.bonus) pickupPopup(crop, res.harvested.bonus, tg, '보너스!');
          coopFeedback(res);
        });
        return;
      }
      if (plot.item) {
        if (tool !== 'water') { toast('물뿌리개로 물을 줄 수 있어요 (2번)'); return; }
        if (plot.watered) { toast(S?.weather?.today === 'rain' ? '비가 와서 밭이 촉촉해요' : '오늘은 이미 물을 줬어요'); return; }
        const cost = S.me.staminaCost?.water ?? 1;
        if (!enoughStamina(cost)) return;
        const dir = G.player.dir;
        const tiles = frontTiles().filter((t) => {
          const pl = PLOT_MAP.get(key(t.gx, t.gy));
          return pl && pl.item && !pl.watered;
        });
        swingThen(tool, () => {
          sfx('splash');
          predict((s) => {
            for (const t of tiles) {
              const pl = s.plots.find((x) => x.gx === t.gx && x.gy === t.gy);
              if (pl) pl.watered = true;
            }
            s.me.stamina = Math.max(0, s.me.stamina - cost);
          });
          impactFx(tiles.length ? tiles : [tg], 'water');
          if (tiles.length > 1) toast(`${tiles.length}칸에 물을 줬어요`, 1400);
          action('water', { ...hereNow(), gx: tg.gx, gy: tg.gy, dir }).then(coopFeedback);
        });
        return;
      }
      if (tool === 'seeds') {
        const seeds = currentSeedList();
        if (!seeds.length) { toast('가방에 씨앗이 없어요. 잡화점에서 사요'); sfx('error'); return; }
        if (G.seed && S.inventory[G.seed]) { plant(G.seed, tg.gx, tg.gy); return; }
        G.useHeld = false;
        openSeedPicker((seed) => plant(seed, tg.gx, tg.gy));
        return;
      }
      if (tool === 'hoe') { toast('이미 갈아 둔 밭이에요'); return; }
      toast('씨앗을 심으려면 씨앗을 골라요 (6번)');
      return;
    }
    if (tool === 'hoe' && inFarmTile(tg.gx, tg.gy) && !solidAt(tg.gx, tg.gy)) {
      const cost = S.me.staminaCost?.hoe ?? 2;
      if (!enoughStamina(cost)) return;
      const dir = G.player.dir;
      const tiles = frontTiles().filter((t) => inFarmTile(t.gx, t.gy) && !solidAt(t.gx, t.gy) && !PLOT_MAP.has(key(t.gx, t.gy)));
      swingThen(tool, () => {
        sfx('hoe');
        hitFeel(1);   // v18 ⑤ 괭이로 땅을 칠 때
        predict((s) => {
          for (const t of tiles) {
            if (!s.plots.some((x) => x.gx === t.gx && x.gy === t.gy)) {
              s.plots.push({ gx: t.gx, gy: t.gy, item: null, growth: 0, watered: false, ready: false, growDays: 0 });
            }
          }
          s.me.stamina = Math.max(0, s.me.stamina - cost);
        });
        impactFx(tiles.length ? tiles : [tg], 'dirt');
        if (tiles.length > 1) toast(`${tiles.length}칸을 갈았어요`, 1400);
        action('till', { gx: tg.gx, gy: tg.gy, dir });
      });
      return;
    }
    if (tool === 'water') {
      // 갈아만 두고 아무것도 안 심은 칸 등 — 물뿌리개를 헛휘두름
      swingThen(tool, () => { sfx('water'); impactFx([tg], 'water'); });
      return;
    }
  }
  swingThen(tool, () => sfx('swing'));
}

export async function plant(seed, gx, gy) {
  if (!(S.inventory?.[seed] > 0)) { toast('가방에 그 씨앗이 없어요'); sfx('error'); return; }
  const crop = (CFG.items[seed] || {}).seed;
  startSwing('seeds');
  predict((s) => {
    const pl = s.plots.find((x) => x.gx === gx && x.gy === gy);
    if (pl && !pl.item) Object.assign(pl, { item: crop, growth: 0, ready: false, watered: false, growDays: (CFG.crops[crop] || {}).growDays || 0 });
    s.inventory[seed] = Math.max(0, (s.inventory[seed] || 0) - 1);
  });
  impactFx([{ gx, gy }], 'seed');
  if ((S.inventory?.[seed] || 0) <= 0) {
    const rest = currentSeedList();
    if (rest.length) G.seed = rest[0];
  }
  await action('plant', { gx, gy, seed });
}

/**
 * 서버에 동작을 보냅니다. 화면은 이미 predict 로 바뀌어 있으니 응답을 기다리게 하지 않습니다.
 *
 * v19 — 요청마다 단조 증가 seq 를 붙입니다. 겹쳐 날아간 요청들(한 묶음)이 모두 돌아왔을 때,
 * 그 묶음에서 **가장 나중에 보낸(seq 가 가장 큰) 요청의 상태만** 화면에 반영합니다. 늦게 도착한 옛 응답이
 * 방금 즉시 반영한 아이템을 되돌리던 순서 역전(v18 계측: 900ms 동안 +1 사라짐)을 막습니다.
 * 묶음이 2개 이상이었으면 서버 처리 순서까지 확실히 맞추려고 한 번 조용히 새로 받습니다(팝업 없음).
 *
 * 실패(ok:false·네트워크)면 opts.undo(S, res) 로 그 동작의 예측만 바로 되돌리고 토스트는 한 번만 띄웁니다.
 * 이미 지나간 연출(팝업·소리·파편)은 그대로 둡니다.
 */
let lastFailToast = { msg: '', at: 0 };
export async function action(type, payload = {}, opts = {}) {
  if (!S) return null;
  const seq = G.actSeq = (G.actSeq || 0) + 1;
  G.inflight = (G.inflight || 0) + 1;
  G.burst = (G.burst || 0) + 1;
  let res;
  try {
    res = await api('/api/action', { body: { type, payload } });
  } catch {
    res = { ok: false, error: 'network', message: '연결이 잠시 끊겼어요' };
  }
  G.inflight--;
  if (res.state && seq > (G.bestSeq || 0)) { G.bestSeq = seq; G.bestState = res.state; }
  else if (res.state) G.staleDropped = (G.staleDropped || 0) + 1;   // 더 새 요청의 응답이 이미 있음 → 버림
  if (!res.ok) {
    if (opts.undo) { try { predict((s) => opts.undo(s, res)); } catch { /* noop */ } }
    if (res.message) {
      const now = performance.now();
      if (res.message !== lastFailToast.msg || now - lastFailToast.at > 1200) { toast(res.message); sfx('error'); }
      lastFailToast = { msg: res.message, at: now };
    }
    G.needResync = true;
  }
  if (G.inflight === 0) {
    const st = G.bestState, many = G.burst > 1;
    G.bestState = null; G.burst = 0;
    if (st) applyState(st);
    if (G.needResync || many || !st) refreshStateSoon();
    G.needResync = false;
  }
  if (!res.ok) return null;
  // 친구 화면도 곧바로 새로고침되게 (밭·회관·의뢰는 둘이 같이 봅니다). 혼자만 바뀌는 대화·찌 던지기는 빼요.
  if (!['talk', 'fishCast'].includes(type)) notifyPeers();
  return res;
}

function penAhead() {
  if(G.scene!=='farm')return false;
  const {gx,gy}=targetTile();
  return penAt(gx,gy);
}
export function interact() {
  if (!S || G.sleeping || modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  // 집안
  if (!isMap()) {
    if (nearPoint(2.6 * T, 4 * T, 30)) { trySleep(); return; }
    if (nearPoint(6.5 * T, 8 * T, 30) || (tileOfFeet().gx === 6 && tileOfFeet().gy === 7)) {
      leaveHouse(Number(G.scene.split(':')[1]) || 0);
      return;
    }
    toast('문 쪽으로 걸어 나가면 밖으로 나가요');
    return;
  }
  const n = npcNear();
  if (n) { talkTo(n); return; }
  const sp = spotPart();
  if (sp) { doPart(sp); return; }
  const door = houseDoorNear();
  if (door?.type === 'house') { enterHouse(door.slot); return; }
  if (door?.type === 'shop') { openShop(); return; }
  if (door?.type === 'hall') { openHall(); return; }
  if (boardNear()) { openBoard(); return; }
  const restSpot = restSpotNear();
  if (restSpot) { restHere(restSpot); return; }
  if (binNear()) { openBin(); return; }
  if (penAhead()) { openRanch(); return; }
  const jar = jarAhead();
  if (jar >= 0) { openJar(jar); return; }
  // 문 앞이 아니면 도구
  useTool();
}

export function anyAction() {
  if (modalOpen()) return;
  if (FISHING.phase) { fishingPress(); return; }
  const door = houseDoorNear();
  const n = npcNear();
  if (!isMap() || door || spotPart() || binNear() || boardNear() || restSpotNear() || penAhead() || jarAhead() >= 0 || n) { interact(); return; }
  useTool();
}

export function talkTo(n) {
  const minute = clockMinute();
  const m = minute % 1440;
  const band = m < 660 ? 'morning' : m < 1080 ? 'day' : m < 1320 ? 'evening' : 'night';
  const fr = S?.life?.friends?.[n.id] || { hearts: 0, talked: false };
  const life = CFG.villagerLife?.[n.id];
  // v21 — 하트 단계별 대사(src/talk.js 정본). 없으면 VILLAGER_LIFE.heartLines 폴백.
  const heartLine = pickHeartLine(CFG, n.id, fr.hearts, {
    day: CLK.day, talkN: n.talkN || 0,
    rain: S?.weather?.today === 'rain', night: band === 'night',
  });
  const heartLines = heartLine ? [heartLine] : (life?.heartLines?.[Math.max(0, Math.min(5, Number(fr.hearts) || 0))] || []);
  // v23 — 그 자리에 서 있을 때만 하는 말(at_deck·at_orchard). 없으면 시간대 대사 그대로.
  const spotLines = n.lines['at_' + n.spot];
  const pool = Array.isArray(spotLines) && spotLines.length
    ? [...spotLines, ...(n.lines[band] || n.lines.day || []), ...heartLines]
    : [...(n.lines[band] || n.lines.day || []), ...heartLines];
  n.talkN = (n.talkN || 0) + 1;
  const idx = pool.length ? Math.floor((CLK.day * 7 + n.talkN) % pool.length) : 0;
  const text = (fr.talked ? pool[idx] : (heartLines[0] || pool[idx])) || '…';
  n.bubble = text;
  n.bubbleAt = performance.now() + 4200;
  showDialogue(n.name, n.role, text, n.id, { face: fr.hearts >= 3 ? 'smile' : 'base' });
  sfx('ui');
  if (!fr.talked && S?.life) {
    action('talk', { npc: n.id }).then((res) => { if (res?.heart) onHeart(res.heart); });
  }
}

export function showDialogue(name, role, text, npcId = '', opts = {}) {
  if (sceneOpen()) endScene(false);
  $('#dlg-name').textContent = name;
  $('#dlg-role').textContent = role;
  $('#dlg-text').textContent = text;
  const fr = npcId ? S?.life?.friends?.[npcId] : null;
  $('#dlg-hearts').textContent = fr ? heartsText(fr.hearts) : '';
  $('#dlg-gift').hidden = !npcId || !S?.life;
  $('#dlg-gift').disabled = !!fr?.gifted;
  $('#dlg-gift').textContent = fr?.gifted ? '오늘 선물 완료' : '선물하기';
  $('#dialogue').dataset.npc = npcId;
  // v19 — 이야기 일(편지 건네기 등)이 이 주민에게 있으면 버튼을 띄웁니다.
  const job = npcId ? npcPart(npcId) : null;
  $('#dlg-story').hidden = !job;
  if (job) $('#dlg-story').textContent = job.part.verb;
  // 초상화 — 그 주민 그림이 없으면 칸을 숨기고 지금 대화창 그대로입니다.
  setFace(opts.face || 'base', npcId);
  $('#dialogue').hidden = false;
  clearTimeout(showDialogue.t);
  showDialogue.t = setTimeout(() => { $('#dialogue').hidden = true; }, npcId ? 9000 : 6000);
}
