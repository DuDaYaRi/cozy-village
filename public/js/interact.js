// 포근한 마을 — 상호작용: 도구 사용 · 서버 동작 요청 · 대화
import { $, CLK, G, T, swingOf } from './core.js';
import { CFG, OBS, PLOT_MAP, S, applyState } from './state.js';
import { api, clockMinute } from './net.js';
import { sfx } from './audio.js';
import { key, solidAt, targetTile, tileOfFeet } from './map.js';
import { swingProgress } from './actors.js';
import { impactFx } from './fx.js';
import { areaShape, areaTiles } from './tools.js';
import { enterHouse, leaveHouse, trySleep } from './days.js';
import { itemName, openBin, openSeedPicker, openShop } from './modals.js';
import { renderHUD, toast } from './hud.js';

// ── 상호작용 ────────────────────────────────────────────
export function modalOpen() { return !$('#modal').hidden || !$('#morning').hidden; }

export function nearPoint(px, py, r = 26) {
  return Math.hypot(G.player.x - px, G.player.y - py) < r;
}

export function npcNear() {
  if (G.scene !== 'world') return null;
  let best = null, bd = 34;
  for (const n of G.npcs) {
    const d = Math.hypot(G.player.x - n.x, G.player.y - n.y);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

export function houseDoorNear() {
  if (G.scene !== 'world') return null;
  for (const h of CFG.houses) {
    const px = h.doorX * T + 8, py = (h.y + h.h) * T + 6;
    if (nearPoint(px, py, 24)) return { type: 'house', slot: h.slot };
  }
  const sp = CFG.shop;
  if (nearPoint(sp.doorX * T + 8, (sp.y + sp.h) * T + 6, 26)) return { type: 'shop' };
  return null;
}

export function binNear() {
  if (G.scene !== 'world') return false;
  return nearPoint(CFG.bin.x * T + 8, (CFG.bin.y + 1) * T, 26);
}

export function targetActionInfo() {
  if (G.scene !== 'world') return null;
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
  sfx('swing');
}

/** 스윙이 타격 지점에 닿는 순간에 실제 동작을 보냅니다(모션과 결과가 따로 놀지 않게). */
export function swingThen(tool, fn) {
  if (G.pending) { const old = G.pending; G.pending = null; try { old.fn(); } catch { /* noop */ } }
  startSwing(tool);
  const spec = swingOf(tool);
  G.pending = { at: performance.now() + spec.dur * spec.hit * 1000, fn };
}

export function frontTiles() {
  const tg = targetTile();
  const shape = (G.tool === 'hoe' || G.tool === 'water') ? areaShape(G.tool) : 'single';
  return areaTiles(shape, tg.gx, tg.gy, G.player.dir);
}

export async function useTool() {
  if (!S || G.sleeping || modalOpen()) return;
  // 스윙 초반에는 입력을 삼켜 모션이 뚝 끊기지 않게 합니다.
  if (G.swing > 0 && swingProgress() < 0.38) return;
  const tool = G.tool;
  const tg = targetTile();
  const k = key(tg.gx, tg.gy);

  // 1) 장애물 — 도구가 맞아야 합니다
  if (G.scene === 'world' && OBS.has(k)) {
    const kind = OBS.get(k);
    const need = { weed: 'scythe', branch: 'scythe', stone: 'pickaxe', tree: 'axe' }[kind];
    if (need && tool !== need) {
      const name = { scythe: '낫', pickaxe: '곡괭이', axe: '도끼' }[need];
      sfx('error');
      toast(`이건 ${name}이 필요해요`);
      return;
    }
    swingThen(tool, async () => {
      if (kind === 'tree') sfx('chop');
      else if (kind === 'stone') sfx('pick');
      else sfx('scythe');
      const res = await action('clear', { gx: tg.gx, gy: tg.gy });
      if (res?.cleared) {
        impactFx([tg], kind === 'tree' ? 'wood' : kind === 'stone' ? 'stone' : 'leaf');
        toast(`${itemName(res.cleared.item)} ${res.cleared.qty}개를 얻었어요`);
        if (res.cleared.kind === 'tree') sfx('chop');
      }
    });
    return;
  }

  // 2) 밭
  if (G.scene === 'world') {
    const plot = PLOT_MAP.get(k);
    if (plot) {
      if (plot.ready) {
        if (tool !== 'hand') { toast('수확은 손으로 해요 (7번)'); sfx('error'); return; }
        swingThen(tool, async () => {
          sfx('harvest');
          const res = await action('harvest', { gx: tg.gx, gy: tg.gy });
          if (res?.harvested) {
            impactFx([tg], 'harvest');
            const bonus = res.harvested.bonus ? ' (보너스 +1!)' : '';
            toast(`${res.harvested.name}을(를) 수확했어요!${bonus}`);
          }
        });
        return;
      }
      if (plot.item) {
        if (tool !== 'water') { toast('물뿌리개로 물을 줄 수 있어요 (2번)'); return; }
        if (plot.watered) { toast('오늘은 이미 물을 줬어요'); return; }
        const tiles = frontTiles();
        swingThen(tool, async () => {
          sfx('splash');
          const res = await action('water', { gx: tg.gx, gy: tg.gy, dir: G.player.dir });
          if (res?.applied) {
            impactFx(res.tiles || [tg], 'water');
            if (res.applied > 1) toast(`${res.applied}칸에 물을 줬어요`);
          }
        });
        return;
      }
      if (tool === 'seeds') {
        const seeds = currentSeedList();
        if (!seeds.length) { toast('가방에 씨앗이 없어요. 잡화점에서 사요'); sfx('error'); return; }
        if (seeds.length === 1 || G.seed === seeds[0] || (G.seed && S.inventory[G.seed])) {
          if (G.seed && S.inventory[G.seed]) { plant(G.seed, tg.gx, tg.gy); return; }
        }
        openSeedPicker((seed) => plant(seed, tg.gx, tg.gy));
        return;
      }
      if (tool === 'hoe') { toast('이미 갈아 둔 밭이에요'); return; }
      toast('씨앗을 심으려면 씨앗을 골라요 (6번)');
      return;
    }
    if (tool === 'hoe' && inFarmTile(tg.gx, tg.gy) && !solidAt(tg.gx, tg.gy)) {
      swingThen(tool, async () => {
        sfx('hoe');
        const res = await action('till', { gx: tg.gx, gy: tg.gy, dir: G.player.dir });
        if (res?.applied) {
          impactFx(res.tiles || [tg], 'dirt');
          if (res.applied > 1) toast(`${res.applied}칸을 갈았어요`);
        }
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
  startSwing('seeds');
  const res = await action('plant', { gx, gy, seed });
  if (res?.ok) {
    impactFx([{ gx, gy }], 'seed');
    const nm = (CFG.items[seed] || {}).name || '씨앗';
    toast(`${nm}을(를) 심었어요`);
    if ((S.inventory?.[seed] || 0) <= 0) {
      const rest = currentSeedList();
      if (rest.length) G.seed = rest[0];
    }
  }
}

export async function action(type, payload = {}) {
  if (!S) return null;
  try {
    const res = await api('/api/action', { body: { type, payload } });
    if (res.state) applyState(res.state);
    if (!res.ok) {
      if (res.message) { toast(res.message); sfx('error'); }
      return null;
    }
    return res;
  } catch {
    toast('연결이 잠시 끊겼어요');
    return null;
  }
}

export function interact() {
  if (!S || G.sleeping || modalOpen()) return;
  // 집안
  if (G.scene !== 'world') {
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
  const door = houseDoorNear();
  if (door?.type === 'house') { enterHouse(door.slot); return; }
  if (door?.type === 'shop') { openShop(); return; }
  if (binNear()) { openBin(); return; }
  // 문 앞이 아니면 도구
  useTool();
}

export function anyAction() {
  if (modalOpen()) return;
  const door = houseDoorNear();
  const n = npcNear();
  if (G.scene !== 'world' || door || binNear() || n) { interact(); return; }
  useTool();
}

export function talkTo(n) {
  const minute = clockMinute();
  const m = minute % 1440;
  const band = m < 660 ? 'morning' : m < 1080 ? 'day' : m < 1320 ? 'evening' : 'night';
  const lines = n.lines[band] || n.lines.day;
  const idx = Math.floor((CLK.day * 7 + minute / 60) % lines.length);
  n.bubble = lines[idx];
  n.bubbleAt = performance.now() + 4200;
  showDialogue(n.name, n.role, lines[idx]);
  sfx('ui');
}

export function showDialogue(name, role, text) {
  $('#dlg-name').textContent = name;
  $('#dlg-role').textContent = role;
  $('#dlg-text').textContent = text;
  $('#dialogue').hidden = false;
  clearTimeout(showDialogue.t);
  showDialogue.t = setTimeout(() => { $('#dialogue').hidden = true; }, 6000);
}
