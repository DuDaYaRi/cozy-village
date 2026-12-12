// 포근한 마을 — 오브젝트·캐릭터·도구 스윙 그리기
import { drawPen } from './ranch.js';
import { dog, stepDog, drawDog } from './eundong.js';
import { canStand, findPath } from './map.js';
import * as ART from '../art.js';
import { G, T, clamp, lerp, swingOf } from './core.js';
import { CFG, CHARS, ICONS, OBJS, OBS, S } from './state.js';
import { drawEmoteBubble, EMOTE_MS } from './emotes.js';
import { isMap, mapOf, sceneOfPeer } from './map.js';
import { ctx, snap } from './view.js';
import { GHOST_LIFE } from './fx.js';
import { now } from './render.js';
import { railSprite, storyDecorDraws, villagerVisible } from './story.js';

// ── v20 1단계 · 오브젝트 배율 사다리 ───────────────────────
// 캐릭터 몸 높이 52px 를 기준으로 오브젝트를 키웁니다. 캐릭터 시트(64×80 셀 PNG)는 그대로 씁니다.
//   나무 124px(2.4배) · 집·상점·회관 152px(2.9배) · 이웃집 128px · 분수 80px · 다 자란 작물 44px
//   (집을 더 키우면 13칸짜리 화면에서는 문 앞에 서도 지붕이 화면 밖으로 잘려 늘 반쯤만 보입니다. 그래서 9.5칸 높이를 넘기지 않습니다.)
// 모든 오브젝트는 **타일 하단 가운데 앵커**로 놓여 발밑이 땅에 닿습니다.
export const ART_H = {
  house: 152, shop: 152, hall: 150, npcHouse: 128,
  tree: 124, blossom: 124, fountain: 80, stall: 48,
  board: 34, bin: 24, hay: 18, bench: 16, lamp: 20, pot: 16, sign: 20,
  scarecrow: 34, post: 16, jar: 24, bed: 32, rock: 16,
  sapling: 34, berry: 28,
  // v23 — 생활 소품 (캐릭터 몸 52px 기준)
  campfire: 28, fruitTree: 92, crate: 16, barrel: 20, picnic: 32,
};

// ── v20 2단계 · 구조물 뒤 캐릭터 비치기 ─────────────────
// 플레이어·친구·주민이 tall 구조물 뒤(그림 영역이 겹치고 발이 구조물 발밑보다 위)에 있으면
// 그 구조물의 알파를 0.50 으로 낮춥니다. 80~150ms 지수 감쇠로 부드럽게 바뀌고, 벗어나면 되돌아옵니다.
// 허수아비·게시판(34px)은 캐릭터 머리(46px)가 늘 보여서 뺐습니다.
const OCCLUDER = new Set(['house', 'shop', 'hall', 'npc-house', 'tree', 'fruit-tree', 'fountain', 'stall']);
const OCC_ALPHA = 0.5, OCC_TAU = 40;
const occAlpha = new Map();     // key → { a, seen }
let occLast = 0, occFrame = 0;
/** 직전 프레임의 가림 박스 — 카메라가 지붕까지 올려보는 데 씁니다(player.js). */
export let occBoxes = [];
const opaqueCache = new WeakMap();

function scratchCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** PNG 의 불투명 영역(alpha>128 — 옅게 구운 바닥 그림자는 빠짐)을 원본 px 로 한 번만 계산합니다. */
function opaqueBox(spr) {
  let b = opaqueCache.get(spr);
  if (b) return b;
  const w = spr.width, h = spr.height;
  const c = scratchCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  try {
    g.drawImage(spr, 0, 0);
    const px = g.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (px[(y * w + x) * 4 + 3] > 128) {
          if (x < x0) x0 = x; if (x > x1) x1 = x;
          if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
  } catch {
    x1 = -1;   // 캔버스가 오염된 경우 — 그림 전체를 불투명으로 봅니다
  }
  b = x1 < 0 ? { x0: 0, y0: 0, x1: w, y1: h } : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
  opaqueCache.set(spr, b);
  return b;
}

/** 캐릭터(가로 18·머리~발 46)와 구조물 그림이 겹치는지 — 대상은 플레이어·친구·주민 모두. */
function occlusionPass(list) {
  const dt = occLast ? Math.min(100, Math.max(0, now - occLast)) : 16;
  occLast = now; occFrame++;
  const k = 1 - Math.exp(-dt / OCC_TAU);
  const feet = list.filter((d) => d.char).map((d) => ({ x: d.x + CHAR_W / 2, y: d.sort }));
  occBoxes = [];
  for (const d of list) {
    if (!d.ok || !d.spr) continue;
    const ob = opaqueBox(d.spr);
    const sx = d.dw / d.spr.width, sy = d.dh / d.spr.height;
    const box = {
      key: d.ok,
      l: d.x + ob.x0 * sx, r: d.x + ob.x1 * sx,
      t: d.y + ob.y0 * sy, b: Math.min(d.y + ob.y1 * sy, d.sort), sort: d.sort,
    };
    occBoxes.push(box);
    const hit = feet.some((f) => f.y < box.sort + 2 && f.x + 9 > box.l && f.x - 9 < box.r && f.y > box.t && f.y - 46 < box.b);
    const st = occAlpha.get(d.ok) || { a: 1 };
    st.a += ((hit ? OCC_ALPHA : 1) - st.a) * k;
    if (Math.abs(st.a - (hit ? OCC_ALPHA : 1)) < 0.005) st.a = hit ? OCC_ALPHA : 1;
    st.seen = occFrame;
    occAlpha.set(d.ok, st);
    d.fa = st.a;
  }
  for (const [key, st] of occAlpha) if (st.seen !== occFrame) occAlpha.delete(key);
}

/** 지금 알파가 1 미만인 구조물 목록(검수·테스트용). */
export const occlusion = () => [...occAlpha].filter(([, st]) => st.a < 0.999).map(([key, st]) => ({ key, a: +st.a.toFixed(3) }));

/** 그림을 목표 높이에 맞춘 크기(가로는 원본 비율 유지). 원본이 이미 그 크기면 1:1 로 그립니다. */
export function fitH(spr, h) {
  if (!spr) return { dw: 0, dh: 0 };
  const dh = Math.max(1, Math.round(h || spr.height));
  return { dw: Math.max(1, Math.round((spr.width * dh) / spr.height)), dh };
}

export function objAnchor(o) {
  // 하단 가운데 앵커 — (cx, baseY) 에 그림의 발밑 가운데를 맞춥니다.
  const stand = (spr, cx, baseY, h, sort, sh) => {
    if (!spr) return null;
    const { dw, dh } = fitH(spr, h);
    return {
      spr, x: Math.round(cx - dw / 2), y: Math.round(baseY - dh), w: dw, h: dh, dw, dh, sort,
      sh: sh || { cx, cy: baseY - 2, rx: Math.round(dw / 2) - 2, ry: 4, a: 0.22 },
    };
  };
  const footprint = (spr, h) => stand(
    spr, o.x * T + (o.w * T) / 2, (o.y + o.h) * T, h, (o.y + o.h) * T,
    { cx: o.x * T + (o.w * T) / 2, cy: (o.y + o.h) * T - 2, rx: Math.round((o.w * T) / 2) + 3, ry: 4, a: 0.20 },
  );
  switch (o.type) {
    case 'house': return footprint(o.roof === 'blue' ? OBJS.houseBlue : OBJS.houseRed, ART_H.house);
    case 'shop': return footprint(OBJS.shop, ART_H.shop);
    case 'hall': return footprint((S?.life?.hall?.stage || 0) >= 1 && OBJS.hall ? OBJS.hall : (OBJS.hallRuin || OBJS.shop), ART_H.hall);
    case 'npc-house': {
      const spr = o.id === 'momo' ? OBJS.npcHouseB : o.id === 'bori' ? OBJS.npcHouseC : OBJS.npcHouse;
      return footprint(spr, ART_H.npcHouse);
    }
    case 'board': return stand(OBJS.board, o.x * T + ((o.w || 2) * T) / 2, (o.y + 1) * T, ART_H.board, (o.y + 1) * T,
      { cx: o.x * T + 16, cy: (o.y + 1) * T - 1, rx: 14, ry: 3, a: 0.22 });
    case 'tree': return stand(
      Math.abs(o.x * 7 + o.y) % 5 === 0 ? OBJS.blossom : OBJS.tree,
      o.x * T + 8, (o.y + 1) * T, ART_H.tree, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 3, rx: 13, ry: 4, a: 0.24 },
    );
    case 'bin': return stand(OBJS.bin, o.x * T + 8, (o.y + 1) * T, ART_H.bin, (o.y + 1) * T);
    case 'rock': return stand(OBJS.rock, o.x * T + 8, (o.y + 1) * T, ART_H.rock, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 7, ry: 3, a: 0.22 });
    case 'bench': return stand(OBJS.bench, o.x * T + 16, (o.y + 1) * T - 1, ART_H.bench, (o.y + 1) * T,
      { cx: o.x * T + 16, cy: (o.y + 1) * T - 1, rx: 15, ry: 3, a: 0.22 });
    case 'lamp': return stand(OBJS.lamp, o.x * T + 8, (o.y + 1) * T, ART_H.lamp, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 4, ry: 2, a: 0.24 });
    case 'pot': return stand(OBJS.pot, o.x * T + 8, (o.y + 1) * T - 1, ART_H.pot, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 5, ry: 2, a: 0.22 });
    case 'sign': return stand(OBJS.sign, o.x * T + 8, (o.y + 1) * T, ART_H.sign, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 4, ry: 2, a: 0.22 });
    case 'post': return stand((G.scene === 'village' && railSprite()) || OBJS.post, o.x * T + 8, (o.y + 1) * T - 1, ART_H.post, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 3, ry: 2, a: 0.20 });
    case 'scarecrow': return stand(OBJS.scarecrow, o.x * T + 8, (o.y + 1) * T, ART_H.scarecrow, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 6, ry: 2, a: 0.24 });
    case 'hay': return stand(OBJS.hay, o.x * T + 8, (o.y + 1) * T - 1, ART_H.hay, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 2, rx: 8, ry: 2, a: 0.22 });
    case 'fountain': return stand(OBJS.fountain, o.x * T + 24, (o.y + 3) * T, ART_H.fountain, (o.y + 3) * T,
      { cx: o.x * T + 24, cy: o.y * T + 40, rx: 22, ry: 6, a: 0.24 });
    case 'stall': return stand(OBJS.stall, o.x * T + 16, (o.y + 2) * T, ART_H.stall, (o.y + 2) * T,
      { cx: o.x * T + 16, cy: (o.y + 2) * T - 3, rx: 18, ry: 4, a: 0.24 });
    // v23 — 생활 공간 소품
    case 'campfire': return stand(OBJS.campfire, o.x * T + 16, (o.y + 1) * T - 1, ART_H.campfire, (o.y + 1) * T,
      { cx: o.x * T + 16, cy: (o.y + 1) * T - 2, rx: 15, ry: 4, a: 0.24 });
    case 'fruit-tree': return stand(OBJS.fruitTree, o.x * T + 8, (o.y + 1) * T, ART_H.fruitTree, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 3, rx: 12, ry: 4, a: 0.24 });
    case 'crate': return stand(OBJS.crate, o.x * T + 8, (o.y + 1) * T - 1, ART_H.crate, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 7, ry: 2, a: 0.22 });
    case 'barrel': return stand(OBJS.barrel, o.x * T + 8, (o.y + 1) * T - 1, ART_H.barrel, (o.y + 1) * T,
      { cx: o.x * T + 8, cy: (o.y + 1) * T - 1, rx: 6, ry: 2, a: 0.22 });
    case 'picnic': {
      // 돗자리는 바닥에 깔린 그림이라 캐릭터보다 **먼저** 그립니다(sort = 칸 위쪽).
      const spr = OBJS.picnic;
      if (!spr) return null;
      const { dw, dh } = fitH(spr, ART_H.picnic);
      return {
        spr, x: Math.round(o.x * T + ((o.w || 3) * T - dw) / 2), y: Math.round((o.y + (o.h || 2)) * T - dh + 4),
        w: dw, h: dh, dw, dh, sort: o.y * T, kind: 'picnic',
      };
    }
    default: return null;
  }
}

export const OBSTACLE_ART = {
  weed: { spr: () => OBJS.weed, x: 0, y: 2, sort: 1 },
  branch: { spr: () => OBJS.branch, x: 0, y: 4, sort: 1 },
  stone: { spr: () => OBJS.rock, x: 0, y: 2, sort: 1 },
  tree: { spr: () => OBJS.tree, x: -15, y: -48, sort: 1 },
  sapling: { spr: () => OBJS.sapling || OBJS.tree, x: 0, y: 0, sort: 1 },
  berry: { spr: () => OBJS.berryBush || OBJS.weed, x: 0, y: 0, sort: 1 },
};

/** 장애물 한 칸 — 나무·묘목은 하단 가운데 앵커로 크게, 잡초·가지·돌·산딸기는 칸 안에 그대로. */
function obstacleItem(spr, kind, gx, gy) {
  const sort = (gy + 1) * T;
  if (kind === 'tree' || kind === 'sapling') {
    const { dw, dh } = fitH(spr, kind === 'tree' ? ART_H.tree : ART_H.sapling);
    return {
      spr, x: Math.round(gx * T + 8 - dw / 2), y: Math.round(sort - dh), w: dw, h: dh, dw, dh, sort, kind: 'obs', gx, gy,
      ok: `obs:${gx},${gy}`,
      sh: { cx: gx * T + 8, cy: sort - 3, rx: kind === 'tree' ? 13 : 7, ry: kind === 'tree' ? 4 : 3, a: 0.24 },
    };
  }
  const berry = kind === 'berry';
  const { dw, dh } = fitH(spr, berry ? ART_H.berry : 16);
  return {
    spr, x: gx * T + Math.round((T - dw) / 2), y: gy * T + Math.round(T - dh), w: dw, h: dh, dw, dh, sort, kind: 'obs', gx, gy,
    sh: { cx: gx * T + 8, cy: sort - 2, rx: berry ? 8 : 6, ry: 3, a: 0.20 },
  };
}

/** 캐릭터가 나무 캐노피 뒤로 들어갔는지는 occlusionPass 가 모든 tall 구조물에 대해 한 번에 판정합니다. */
let dogTime = 0;
export function drawObjects() {
  const drawList = [];
  if (isMap()) {
    for (const o of mapOf().objects) {
      const a = objAnchor(o);
      if (a) drawList.push({ ...a, kind: 'obj', o, ok: OCCLUDER.has(o.type) ? `obj:${o.type}:${o.x}:${o.y}` : null });
    }
  }
  if (G.scene === 'farm') {
    for (const [kind,pen] of Object.entries(S?.ranch||{})) {
      const at=CFG.stock?.[kind];
      if(at)drawList.push({kind:'pen',animal:kind,pen,x:at.gx*T,sort:(at.gy+2)*T});
    }
    // 절임통 (회관 3단계 이후 산 만큼)
    for (const j of S?.life?.jars?.slots || []) {
      const at = CFG.jarSlots[j.slot];
      if (!at || !OBJS.jar) continue;
      const jh = fitH(OBJS.jar, ART_H.jar);
      drawList.push({
        spr: OBJS.jar, x: Math.round(at.x * T + 8 - jh.dw / 2), y: (at.y + 1) * T - jh.dh, w: jh.dw, h: jh.dh, dw: jh.dw, dh: jh.dh, sort: (at.y + 1) * T,
        sh: { cx: at.x * T + 8, cy: (at.y + 1) * T - 1, rx: 6, ry: 2, a: 0.24 }, kind: 'jar', jar: j,
      });
    }
    for (const [k, kind] of OBS) {
      const [gx, gy] = k.split(',').map(Number);
      const spr = OBSTACLE_ART[kind] ? OBSTACLE_ART[kind].spr() : null;
      if (!spr) continue;
      drawList.push(obstacleItem(spr, kind, gx, gy));
    }
    for (const g of G.ghosts || []) {
      const spr = OBSTACLE_ART[g.kind] ? OBSTACLE_ART[g.kind].spr() : null;
      if (!spr) continue;
      drawList.push({
        ...obstacleItem(spr, g.kind, g.gx, g.gy),
        kind: 'ghost', ok: null, p: Math.max(0, g.t) / GHOST_LIFE, tree: g.kind === 'tree',
      });
    }
  }
  if (isMap()) drawList.push(...storyDecorDraws());
  if (!isMap()) {
    drawList.push({ spr: OBJS.bed, x: 2 * T, y: 3 * T, w: 16, h: 32, sort: 5.5 * T, kind: 'bed' });
  }
  // 캐릭터도 같은 목록에 넣고 y로 정렬
  const p = G.player;
  drawList.push({ char: true, x: p.x - CHAR_W / 2, y: p.y - CHAR_H, sort: p.y, who: 'me' });
  for (const peer of G.peers.values()) {
    if (sceneOfPeer(peer) !== G.scene) continue;
    drawList.push({ char: true, x: peer.rx - CHAR_W / 2, y: peer.ry - CHAR_H, sort: peer.ry, who: 'peer', peer });
  }
  if (G.scene === 'village') {
    for (const n of G.npcs) if (villagerVisible(n.id)) drawList.push({ char: true, x: n.x - CHAR_W / 2, y: n.y - CHAR_H, sort: n.y, who: 'npc', npc: n });
  }
  if (G.scene === "farm") {
    stepDog(dog, Math.min(0.05, Math.max(0, (now-dogTime)/1000)), p, findPath, canStand);
    drawList.push({kind:"dog", sort:dog.y, sh:{cx:dog.x,cy:dog.y-1,rx:9,ry:3,a:0.22}});
  }
  dogTime = now;
  drawList.sort((a, b) => a.sort - b.sort);
  occlusionPass(drawList);
  // 접지 그림자 먼저 — 오브젝트가 땅에 붙어 보이게 (비치는 구조물은 그림자도 같이 옅게)
  for (const d of drawList) {
    if (d.sh) groundShadow(d.sh.cx, d.sh.cy, d.sh.rx, d.sh.ry, d.sh.a * (d.fa == null ? 1 : d.fa));
    else if (d.kind === 'obs') {
      const gy = (d.sort || 0) - 1;
      groundShadow(d.x + (d.w || 16) / 2, gy, d.w > 20 ? 11 : 6, 3, 0.22);
    }
  }
  for (const d of drawList) {
    if (d.char) {
      if (d.who === 'me') drawMe(now);
      else if (d.who === 'peer') drawPeer(d.peer, now);
      else drawNpc(d.npc, now);
    } else if (d.kind === 'pen') {
      drawPen(ctx,d.animal,d.x,d.sort,d.pen,S.day,now);
    } else if (d.kind === 'dog') {
      drawDog(ctx,dog,Math.hypot(p.x-dog.x,p.y-dog.y)<55);
    } else if (d.kind === 'bed') {
      ctx.drawImage(d.spr, d.x, d.y);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(d.x + 6, d.y + 4, 4, 3);
    } else if (d.kind === 'jar') {
      ctx.drawImage(d.spr, Math.round(d.x), Math.round(d.y));
      if (d.jar.item) {
        // 익는 중이면 작은 거품, 다 익었으면 반짝임
        const tw = (Math.sin(now / 240 + d.jar.slot) + 1) / 2;
        ctx.fillStyle = d.jar.ready ? `rgba(255,236,150,${0.55 + tw * 0.45})` : `rgba(240,230,210,${0.35 + tw * 0.3})`;
        ctx.fillRect(Math.round(d.x) + 7, Math.round(d.y) - 3 - Math.round(tw * 2), 2, 2);
        if (d.jar.ready) ctx.fillRect(Math.round(d.x) + 11, Math.round(d.y) + 1, 1, 1);
      }
    } else if (d.kind === 'ghost') {
      // 밑동을 기준으로 납작하게 눌리며 흐려집니다. 나무는 살짝 옆으로 기울며 쓰러지는 느낌.
      const w = d.dw || d.spr.width, h = d.dh || d.spr.height;
      const flip = (d.gx * 7 + d.gy * 13) & 1;
      const sx = 1 + 0.2 * d.p, sy = 1 - 0.6 * d.p;
      ctx.save();
      ctx.globalAlpha = 1 - d.p;
      ctx.translate(Math.round(d.x) + w / 2, Math.round(d.y) + h);
      if (d.tree) ctx.rotate((flip ? -1 : 1) * 0.5 * d.p);
      ctx.scale(flip ? -sx : sx, sy);
      ctx.drawImage(d.spr, -w / 2, -h);
      ctx.restore();
    } else if (d.kind === 'obs' && ((d.gx * 7 + d.gy * 13) & 1)) {
      // 장애물은 자리마다 좌우를 뒤집어 같은 그림이 반복돼 보이지 않게
      const w = d.dw || d.spr.width, h = d.dh || d.spr.height;
      ctx.save();
      if (d.fa < 1) ctx.globalAlpha = d.fa;
      ctx.translate(Math.round(d.x) + w, Math.round(d.y));
      ctx.scale(-1, 1);
      ctx.drawImage(d.spr, 0, 0, w, h);
      ctx.restore();
    } else {
      if (d.o && d.o.type === 'campfire') drawFireGlow(d, now);
      if (d.fa < 1) {
        ctx.save();
        ctx.globalAlpha = d.fa;
        drawSprite(d);
        ctx.restore();
      } else drawSprite(d);
    }
  }
  drawEmoteLayer(now);
}

// ── v21 머리 위 이모티콘 · 협동 하트 ─────────────────────
// 캐릭터와 같은 캔버스에 그려서 화면 배율이 달라도 같이 따라갑니다. 그림 파일은 쓰지 않습니다.
function drawEmoteLayer(t) {
  if (G.myEmote && t < G.myEmote.until) {
    drawEmoteBubble(ctx, G.myEmote.e, G.player.x, G.player.y, G.myEmote.until - EMOTE_MS, t);
  }
  for (const peer of G.peers.values()) {
    if (sceneOfPeer(peer) !== G.scene) continue;
    if (peer.emote && t < (peer.emoteUntil || 0)) {
      drawEmoteBubble(ctx, peer.emote, peer.rx, peer.ry, (peer.emoteUntil || 0) - EMOTE_MS, t);
    }
  }
  const fx = G.coopFx;
  if (fx && fx.length) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i];
      const age = (t - f.at) / 1000;
      if (age > 1.1) { fx.splice(i, 1); continue; }
      const rise = age * 22;
      const a = 1 - age / 1.1;
      ctx.fillStyle = `rgba(226,87,76,${(a * 0.9).toFixed(3)})`;
      const x = Math.round(f.x), y = Math.round(f.y - rise);
      ctx.fillRect(x - 2, y - 1, 2, 2); ctx.fillRect(x + 1, y - 1, 2, 2);
      ctx.fillRect(x - 3, y + 1, 7, 2); ctx.fillRect(x - 2, y + 3, 5, 1); ctx.fillRect(x - 1, y + 4, 3, 1);
    }
  }
}


/** 그림 한 장 — 새 원화는 목표 크기 그대로(1:1)라 화질 손실이 없습니다. */
// v23 — 모닥불: 은은한 불빛 번짐 + 타오르는 작은 불티(밤에도 따뜻해 보이게)
function drawFireGlow(d, t) {
  const cx = d.x + d.dw / 2, cy = d.y + d.dh * 0.62;
  const flick = 0.5 + 0.5 * Math.sin(t / 170) * Math.sin(t / 97 + 1.3);
  const r = 26 + flick * 5;
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
  grad.addColorStop(0, `rgba(255,196,104,${0.20 + flick * 0.10})`);
  grad.addColorStop(0.55, 'rgba(255,160,70,0.09)');
  grad.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ph = (t / 900 + i / 3) % 1;
    const ex = cx + Math.sin(t / 420 + i * 2.1) * 5;
    const ey = cy - 8 - ph * 16;
    ctx.fillStyle = `rgba(255,${186 + Math.round(ph * 40)},120,${(1 - ph) * 0.75})`;
    ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1);
  }
}

function drawSprite(d) {
  if (d.dw && d.dh) ctx.drawImage(d.spr, Math.round(d.x), Math.round(d.y), d.dw, d.dh);
  else ctx.drawImage(d.spr, Math.round(d.x), Math.round(d.y));
}

export function charFrame(anim, moving) {
  if (!moving) return 0;
  return Math.floor(anim) % 4;
}

export const CHAR_W = ART.CHAR_W || 24, CHAR_H = ART.CHAR_H || 36;

// 픽셀 단위 계단 타원 그림자 — 부드럽게 퍼지되 도트가 살아 있습니다.
export function groundShadow(cx, cy, rx, ry, a = 0.24) {
  if (a == null) a = 0.24;
  cx = snap(cx); cy = snap(cy);   // v18 — 캐릭터와 같은 디바이스 픽셀 격자
  for (let dy = -ry; dy <= ry; dy++) {
    const fall = 1 - Math.abs(dy) / (ry + 1);
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((ry + 0.4) * (ry + 0.4)))));
    if (w < 1) continue;
    ctx.fillStyle = `rgba(48,33,22,${(a * fall).toFixed(3)})`;
    ctx.fillRect(cx - w, cy + dy, w * 2, 1);
  }
}

export function drawShadow(x, y) {
  groundShadow(x, y + 1, 7, 3, 0.34);
}

export function drawCharSprite(spr, x, y) {
  // v18 — 월드 정수 px 로 반올림하면 카메라와 따로 놀아 1px 떨렸습니다. 디바이스 픽셀 격자에 맞춥니다.
  ctx.drawImage(spr, snap(x - CHAR_W / 2), snap(y - CHAR_H));
}

export function drawMe(t) {
  const p = G.player;
  const set = CHARS[p.lookKey || 'boy'];
  const af = actionFrame();
  let spr, dip = 0;
  if (af != null && set.action) {
    spr = set.action[p.dir][af];
    const pr = swingProgress();
    dip = pr > 0.4 && pr < 0.82 ? 1 : 0;   // 내려치는 순간 1px 내려앉는 무게
  } else {
    spr = set[p.dir][charFrame(p.anim, p.moving)];
  }
  drawShadow(p.x, p.y);
  drawCharSprite(spr, p.x, p.y + dip);
  drawSwing(t);
}

export function drawPeer(peer, t) {
  const set = CHARS[peer.character === 'girl' ? 'girl' : 'boy'];
  const f = charFrame(t / 120 + peer.x * 0.1, peer.moving);
  // v18 — 친구 위치는 이동 중 10Hz 로 옵니다. 프레임 수와 상관없이 같은 속도로 따라가도록 dt 기반 지수 보간
  // (시간상수 1/12 초 ≈ 83ms, 다음 패킷 100ms 전에 약 70% 따라잡음). 한 번에 48px 넘게 튀면(장면 이동) 바로 옮깁니다.
  const pdt = Math.min(0.1, Math.max(0, (t - (peer.drawAt || t)) / 1000));
  peer.drawAt = t;
  if (!Number.isFinite(peer.rx) || !Number.isFinite(peer.ry) || Math.hypot(peer.x - peer.rx, peer.y - peer.ry) > 48) {
    peer.rx = peer.x; peer.ry = peer.y;
  }
  else {
    const k = 1 - Math.exp(-12 * pdt);
    peer.rx = lerp(peer.rx, peer.x, k);
    peer.ry = lerp(peer.ry, peer.y, k);
  }
  drawShadow(peer.rx, peer.ry);
  const swinging = peer.swing && t - (peer.swingAt || 0) < 480;
  if (swinging && set.action && set.action[peer.dir]) {
    const k = clamp((t - (peer.swingAt || 0)) / 440, 0, 1);
    drawCharSprite(set.action[peer.dir][k < 0.35 ? 0 : k < 0.7 ? 1 : 2], peer.rx, peer.ry);
    drawToolArc({
      tool: peer.tool || 'hoe', dir: peer.dir || 'down', prog: k,
      x: peer.rx, y: peer.ry, trail: false,
    });
  } else {
    drawCharSprite(set[peer.dir] ? set[peer.dir][f] : set.down[0], peer.rx, peer.ry);
  }
}

export function drawNpc(n, t) {
  const set = CHARS[n.id] || CHARS.dal;
  const f = charFrame(n.anim, n.moving);
  drawShadow(n.x, n.y);
  drawCharSprite(set[n.dir][f], n.x, n.y);
}

// ── 스윙 진행도 ─────────────────────────────────────────
export function swingProgress() {
  if (G.swingDur <= 0) return 1;
  return clamp(1 - G.swing / G.swingDur, 0, 1);
}
export function actionFrame() {
  if (G.swing <= 0) return null;
  const p = swingProgress();
  return p < 0.34 ? 0 : p < 0.74 ? 1 : 2;
}
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// 타격 시점(hit)에 이미 목표 방향(0.86)에 닿도록 앞쪽에 힘을 싣는 곡선.
// 남은 구간은 14%만 더 따라 나가 '휙 내려치고 살짝 파고드는' 느낌을 냅니다.
export function swingEase(p, hit = 0.52) {
  if (p <= hit) return 0.86 * (1 - Math.pow(1 - p / hit, 2.2));
  return 0.86 + 0.14 * ((p - hit) / Math.max(0.001, 1 - hit));
}

// 방향별 기준 각도(도) — 화면 좌표(오른쪽 0°, 아래 90°)
export const FACE_ANGLE = { right: 0, down: 90, left: 180, up: -90 };

export function swingShape(tool, kind) {
  // len: 손까지 거리 · extra: 종류별로 더 크게 따라 나가는 각도
  if (kind === 'chop') return { len: 24, extra: 0, size: 24 };
  if (kind === 'pour') return { len: 22, extra: 26, size: 22 };
  if (kind === 'sweep') return { len: 27, extra: 48, size: 24 };
  if (kind === 'toss') return { len: 19, extra: 8, size: 18 };
  return { len: 19, extra: 6, size: 18 };
}

// ── v16 · 도구 손잡이 자리 ───────────────────────────────
// 액션 시트(yujun/jieun-action)의 주먹 좌표에 손잡이를 붙입니다.
//   [dx, dy] = 발 기준 픽셀(셀 64×80 기준 x-32, y-80) · ang = 도구 날이 향하는 각도(도)
//   프레임0 준비(머리 위) → 프레임1 타격(몸 앞) → 프레임2 마무리(허리 아래)
export const ACTION_HAND = {
  down: [[17, -48, -70], [4, -16, 76], [4, -11, 86]],
  up: [[15, -49, -70], [13, -20, 78], [13, -18, 88]],
  left: [[-4, -53, -52], [-13, -23, 172], [-6, -15, 162]],
};
export const HAND_EASE = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function handPose(dir, prog) {
  const flip = dir === 'right';                    // 우측은 좌측의 정확한 거울상
  const list = ACTION_HAND[flip ? 'left' : (ACTION_HAND[dir] ? dir : 'down')];
  const p = clamp(prog, 0, 1);
  const seg = p < 0.5 ? 0 : 1;
  const a = list[seg], b = list[seg + 1];
  const t = HAND_EASE(clamp((p - seg * 0.5) / 0.5, 0, 1));
  const dx = a[0] + (b[0] - a[0]) * t;
  const dy = a[1] + (b[1] - a[1]) * t;
  const ang = a[2] + (b[2] - a[2]) * t;
  return flip ? { dx: -dx, dy, ang: 180 - ang } : { dx, dy, ang };
}

export function drawToolArc({ tool, dir, prog, x, y, trail = true }) {
  const shape = swingShape(tool, swingOf(tool).kind);
  const icon = ICONS[tool] || ICONS.hoe;
  const pose = handPose(dir, prog);
  const ang = pose.ang * Math.PI / 180;
  const hx = x + pose.dx;
  const hy = y + pose.dy;
  const sz = shape.size || 20;

  // 궤적(swoosh) — 방금 지나온 손잡이·날 자리를 옅게 남깁니다.
  if (trail && prog > 0.08 && prog < 0.97) {
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const back = handPose(dir, clamp(prog - (i + 1) * 0.033, 0, 1));
      const aa = back.ang * Math.PI / 180;
      const al = (1 - i / steps) * 0.3;
      ctx.fillStyle = `rgba(255,250,225,${al.toFixed(3)})`;
      const sx = x + back.dx + Math.cos(aa) * sz * 0.55;
      const sy = y + back.dy + Math.sin(aa) * sz * 0.55;
      const mx = x + back.dx + Math.cos(aa) * (sz * 0.95);
      const my = y + back.dy + Math.sin(aa) * (sz * 0.95);
      ctx.fillRect(snap(sx) - 1, snap(sy) - 1, 3, 3);
      ctx.fillRect(snap(mx) - 1, snap(my) - 1, 2, 2);
    }
  }

  // 손 — 주먹 위에 손잡이 끝이 오도록 살색 손을 얹습니다.
  ctx.fillStyle = 'rgba(60,40,25,0.5)';
  ctx.fillRect(snap(hx) - 2, snap(hy) + 1, 4, 1);
  ctx.fillStyle = '#f2c49a';
  ctx.fillRect(snap(hx) - 1, snap(hy) - 1, 3, 3);

  // 아이콘은 손잡이 끝(왼쪽 아래 모서리)이 주먹에 오게 놓고, 손잡이가 ang 쪽을 향하게 돌립니다.
  // (아이콘 기본 손잡이 방향 = 오른쪽 위 45°)
  ctx.save();
  ctx.translate(snap(hx), snap(hy));
  ctx.rotate(ang + Math.PI / 4);
  ctx.drawImage(icon, -sz * 0.06, -sz * 0.94, sz, sz);
  ctx.restore();
  return { hx, hy, ang };
}

export function drawSwing() {
  if (G.swing <= 0) return;
  const prog = swingProgress();
  const p = G.player;
  drawToolArc({ tool: G.swingTool || G.tool, dir: G.swingDir || p.dir, prog, x: p.x, y: p.y });
}
