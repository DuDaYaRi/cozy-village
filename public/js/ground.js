// 포근한 마을 — 바닥 렌더링: 주기 시트 · 데칼 · v14 경계 자동 타일링
import { G, T } from './core.js';
import { CFG, CROP_ART, DECOR, PLOT_MAP, TILES } from './state.js';
import { VH, VW, ctx, zoom } from './view.js';
import { isMap, key, sceneGround, sceneH, sceneW } from './map.js';

// ── v13 바닥: 주기 시트에서 이 칸의 16×16 조각을 그립니다 ─────────
// 시트가 이어지는 주기 텍스처라 옆 칸과 자연스럽게 연결됩니다.
export function drawTile(g, x, y, offY = 0) {
  if (!g || !g.img) return;
  const n = g.n || 1;
  const sx = ((((x % n) + n) % n) * T);
  const sy = (((((y % n) + n) % n) * T) + offY) % g.img.height;
  ctx.drawImage(g.img, sx, sy, T, T, x * T, y * T, T, T);
}

export function vhash(x, y, seed) {
  let n = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  return (((n ^ (n >>> 16)) >>> 0) % 1000003) / 1000003;
}

export function decal(x, y, seed, list, chance, spread = 4) {
  if (!DECOR || !DECOR.length) return;
  if (vhash(x, y, seed) > chance) return;
  const d = DECOR[Math.floor(vhash(x, y, seed + 1) * DECOR.length) % DECOR.length];
  if (!d) return;
  const dx = Math.round(vhash(x, y, seed + 2) * spread * 2 - spread);
  const dy = Math.round(vhash(x, y, seed + 3) * spread * 1.4 - spread * 0.5);
  ctx.drawImage(d, Math.round(x * T + dx), Math.round(y * T + dy));
}

// ── v14 바닥 경계 자동 타일링 ────────────────────────────
// 돌길·광장·모래는 이웃 8칸을 보고 바깥 모서리를 둥글게 다듬고, 경계에는 그 자리 잔디
// 끝단이 1~2px 스며들게 그립니다. 16×16 격자 그대로 칼같이 끊기던 절단선을 없앱니다.
export const EDGE_CHARS = new Set([':', '=', 's']);
export const EDGE_PAD = 2;
export const EDGE_SIZE = T + EDGE_PAD * 2;
export const EDGE_CACHE = new Map();
export const PIX_CACHE = new Map();

export function sheetPixels(kind) {
  if (PIX_CACHE.has(kind)) return PIX_CACHE.get(kind);
  const tile = TILES && TILES[kind];
  let out = null;
  if (tile && tile.img) {
    const c = document.createElement('canvas');
    c.width = tile.img.width;
    c.height = tile.img.height;
    const cx2 = c.getContext('2d', { willReadFrequently: true });
    cx2.imageSmoothingEnabled = false;
    cx2.drawImage(tile.img, 0, 0);
    out = { w: c.width, h: c.height, data: cx2.getImageData(0, 0, c.width, c.height).data };
  }
  PIX_CACHE.set(kind, out);
  return out;
}

// 월드 픽셀 좌표 → 주기 시트 안의 픽셀 인덱스 (칸마다 (x%n, y%n) 조각을 쓰는 규칙과 같습니다)
export function texIndex(s, wx, wy) {
  if (!s) return -1;
  const n = Math.max(1, Math.round(s.w / T));
  const gx = Math.floor(wx / T), gy = Math.floor(wy / T);
  const sx = (((((gx % n) + n) % n) * T + (wx - gx * T)) % s.w + s.w) % s.w;
  const sy = (((((gy % n) + n) % n) * T + (wy - gy * T)) % s.h + s.h) % s.h;
  return (sy * s.w + sx) * 4;
}

export function edgeNoise(t, seed) {
  const i = Math.floor(t), f = t - i;
  const a = vhash(i, seed, 17), b = vhash(i + 1, seed, 17);
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

export function edgeComposite(x, y, ch) {
  const ck = `${G.scene}|${x},${y}`;
  const hit = EDGE_CACHE.get(ck);
  if (hit) return hit;
  const stone = ch === ':' || ch === '=';
  const kind = ch === ':' ? 'path' : ch === '=' ? 'plaza' : 'sand';
  const otherCh = stone ? (ch === ':' ? '=' : ':') : null;
  const sameCh = stone ? (c) => c === ':' || c === '=' : (c) => c === 's';
  const g = sceneGround();
  const at = (dx, dy) => {
    const row = g[y + dy];
    if (!row) return '#';
    const v = row[x + dx];
    return v === undefined ? '#' : v;
  };
  const nN = at(0, -1), nE = at(1, 0), nS = at(0, 1), nW = at(-1, 0);
  const oN = !sameCh(nN), oE = !sameCh(nE), oS = !sameCh(nS), oW = !sameCh(nW);
  const gapNE = !sameCh(at(1, -1)), gapNW = !sameCh(at(-1, -1));
  const gapSE = !sameCh(at(1, 1)), gapSW = !sameCh(at(-1, 1));

  const cv = document.createElement('canvas');
  cv.width = EDGE_SIZE; cv.height = EDGE_SIZE;
  const cx2 = cv.getContext('2d', { willReadFrequently: true });
  const img = cx2.createImageData(EDGE_SIZE, EDGE_SIZE);
  const out = img.data;

  const sheet = sheetPixels(kind);
  const altSheet = otherCh ? sheetPixels(otherCh) : null;
  const grassSheet = sheetPixels('grass');

  // 폭 1칸짜리 길은 양쪽 테두리가 함께 깎이면 길이 끊겨 보입니다 — 좁은 축은 흔들림을 줄입니다
  const ampY = oN && oS ? 0.9 : 2.5;
  const ampX = oE && oW ? 0.9 : 2.5;
  const ragged = (base, amp, seed) => (t) =>
    base + amp * edgeNoise(t * 0.12, seed) + amp * 0.45 * edgeNoise(t * 0.45, seed + 3);
  const fN = ragged(0.15, ampY, 11);
  const fS = ragged(0.15, ampY, 12);
  const fW = ragged(0.15, ampX, 13);
  const fE = ragged(0.15, ampX, 14);
  const rad = (a, b, seed) => 3.8 + 1.9 * vhash(x * 5 + a, y * 5 + b, seed);
  const rNW = rad(0, 0, 31), rNE = rad(1, 0, 32), rSW = rad(0, 1, 33), rSE = rad(1, 1, 34);

  for (let v = 0; v < T; v++) {
    const rowBase = (v + EDGE_PAD) * EDGE_SIZE + EDGE_PAD;
    const cvv = v + 0.5;
    for (let u = 0; u < T; u++) {
      const cuu = u + 0.5;
      const o = (rowBase + u) * 4;
      const wx = x * T + u, wy = y * T + v;
      const dN = oN ? cvv - fN(wx) : 1e9;
      const dS = oS ? (T - fS(wx)) - cvv : 1e9;
      const dW = oW ? cuu - fW(wy) : 1e9;
      const dE = oE ? (T - fE(wy)) - cuu : 1e9;
      const dIn = Math.min(dN, dS, dW, dE);
      let inside = dIn > 0;
      // 볼록 모서리는 둥글게
      if (inside && oN && oW && cuu < rNW && cvv < rNW && Math.hypot(rNW - cuu, rNW - cvv) > rNW) inside = false;
      if (inside && oN && oE && cuu > T - rNE && cvv < rNE && Math.hypot(cuu - (T - rNE), rNE - cvv) > rNE) inside = false;
      if (inside && oS && oW && cuu < rSW && cvv > T - rSW && Math.hypot(rSW - cuu, cvv - (T - rSW)) > rSW) inside = false;
      if (inside && oS && oE && cuu > T - rSE && cvv > T - rSE && Math.hypot(cuu - (T - rSE), cvv - (T - rSE)) > rSE) inside = false;
      // 오목 모서리(대각선만 잔디)는 잔디가 파고든 자리만큼 둥글게 파냅니다
      if (inside) {
        const rn = 2.3;
        if (!oN && !oW && gapNW && cuu < rn && cvv < rn && Math.hypot(cuu, cvv) < rn) inside = false;
        if (!oN && !oE && gapNE && cuu > T - rn && cvv < rn && Math.hypot(cuu - T, cvv) < rn) inside = false;
        if (!oS && !oW && gapSW && cuu < rn && cvv > T - rn && Math.hypot(cuu, cvv - T) < rn) inside = false;
        if (!oS && !oE && gapSE && cuu > T - rn && cvv > T - rn && Math.hypot(cuu - T, cvv - T) < rn) inside = false;
      }
      if (!inside) {
        // 남·동쪽 바깥으로만 부드러운 접지 그림자
        let sh = 0;
        if (oS) sh = Math.max(sh, -dS / 1.6);
        if (oE) sh = Math.max(sh, -dE / 1.6);
        if (sh > 0 && sh < 1) {
          const a = Math.round((1 - sh) * 62);
          if (a > 4) { out[o] = 54; out[o + 1] = 41; out[o + 2] = 27; out[o + 3] = a; }
        }
        continue;
      }
      let si = texIndex(sheet, wx, wy);
      let src = sheet;
      // 광장 ↔ 길은 톤이 같아졌지만 무늬가 달라, 만나는 자리를 디더로 섞습니다
      if (altSheet) {
        let w = 0;
        if (nN === otherCh) w = Math.max(w, 1 - cvv / 6);
        if (nS === otherCh) w = Math.max(w, 1 - (T - cvv) / 6);
        if (nW === otherCh) w = Math.max(w, 1 - cuu / 6);
        if (nE === otherCh) w = Math.max(w, 1 - (T - cuu) / 6);
        if (w > 0 && vhash(wx, wy, 91) < w * w * 0.9) { si = texIndex(altSheet, wx, wy); src = altSheet; }
      }
      let r = src.data[si], gg = src.data[si + 1], b = src.data[si + 2];
      // 가장 가까운 바깥 칸이 잔디면, 그 자리 잔디색으로 테두리를 덮습니다
      let nearCh, along, nk;
      if (dN <= dS && dN <= dW && dN <= dE) { nearCh = nN; along = wx; nk = [0, -1]; }
      else if (dS <= dW && dS <= dE) { nearCh = nS; along = wx; nk = [0, 1]; }
      else if (dW <= dE) { nearCh = nW; along = wy; nk = [-1, 0]; }
      else { nearCh = nE; along = wy; nk = [1, 0]; }
      const grassNear = nearCh === '.' || nearCh === ',' || nearCh === ';';
      if (grassNear && dIn < 5.2) {
        // 잔디가 돌 테두리를 덮는 깊이 — 가장자리를 따라 부드러운 덩어리 + 1px 잔결
        const lobeAmp = (nk[0] ? ampX : ampY) * 0.92;
        const lobe = 0.12 + lobeAmp * edgeNoise(along * 0.14 + (x + y) * 0.9, 41);
        const over = lobe + (vhash(wx, wy, 23) < 0.3 ? 0.55 : 0);
        if (dIn < over) {
          // 덮는 픽셀은 바로 옆 잔디 칸의 같은 자리 색을 씁니다 — 이웃 잔디와 톤이 이어지도록
          const gi = texIndex(grassSheet, wx - nk[0] * T, wy - nk[1] * T);
          r = grassSheet.data[gi]; gg = grassSheet.data[gi + 1]; b = grassSheet.data[gi + 2];
        } else if (dIn < over + 1.2) {
          r *= 0.86; gg *= 0.86; b *= 0.84;
        }
      } else if (dIn < 1.2) {
        r *= 0.88; gg *= 0.88; b *= 0.86;
      }
      out[o] = r; out[o + 1] = gg; out[o + 2] = b; out[o + 3] = 255;
    }
  }
  cx2.putImageData(img, 0, 0);
  EDGE_CACHE.set(ck, cv);
  return cv;
}

// 바닥 시트의 한 변 띠만 그립니다 (경계가 깎인 자리 밑에 이웃 바닥이 비치도록)
export function drawTileStrip(g, x, y, dx, dy, d = 3) {
  if (!g || !g.img) return;
  const n = g.n || 1;
  const sx = ((((x % n) + n) % n) * T);
  const sy = ((((y % n) + n) % n) * T);
  let sX = sx, sY = sy, w = T, h = T;
  let dX = x * T, dY = y * T;
  if (dy < 0) { h = d; }
  else if (dy > 0) { sY = sy + T - d; dY = y * T + T - d; h = d; }
  else if (dx < 0) { w = d; }
  else if (dx > 0) { sX = sx + T - d; dX = x * T + T - d; w = d; }
  ctx.drawImage(g.img, sX, sY, w, h, dX, dY, w, h);
}

// 돌길·광장·모래 칸을 경계 합성 타일로 그리고, 테두리에 풀포기를 얹습니다
export function drawEdgeGround(x0, y0, x1, y1) {
  const g = sceneGround();
  const at = (x, y, dx, dy) => {
    const row = g[y + dy];
    if (!row) return '#';
    const v = row[x + dx];
    return v === undefined ? '#' : v;
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      if (!EDGE_CHARS.has(ch)) continue;
      const stone = ch !== 's';
      const same = stone ? (c) => c === ':' || c === '=' : (c) => c === 's';
      let solid = true;
      for (let dy = -1; dy <= 1 && solid; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (!same(at(x, y, dx, dy))) { solid = false; break; }
        }
      }
      if (solid) {
        drawTile(ch === ':' ? TILES.path : ch === '=' ? TILES.plaza : TILES.sand, x, y);
        continue;
      }
      // 깎여 나간 테두리 밑으로 옆 바닥이 이어져 보이도록 먼저 깔아 둡니다
      drawTile(TILES.grass, x, y);
      for (const [ddx, ddy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const c = at(x, y, ddx, ddy);
        if (same(c)) continue;
        const strip = c === '~' ? TILES.water : c === 's' ? TILES.sand
          : c === 'B' ? TILES.bridge : c === '#' ? TILES.cliff : null;
        if (strip) drawTileStrip(strip, x, y, ddx, ddy, 3);
      }
      ctx.drawImage(edgeComposite(x, y, ch), x * T - EDGE_PAD, y * T - EDGE_PAD);
    }
  }
  if (!DECOR || DECOR.length < 2) return;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      if (ch !== ':' && ch !== '=') continue;
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const c = at(x, y, dx, dy);
        if (!(c === '.' || c === ',' || c === ';')) continue;
        if (vhash(x * 3 + dx, y * 5 + dy, 51) > 0.22) continue;
        const d = DECOR[[0, 1, 7][Math.floor(vhash(x * 7 + dx, y * 3 + dy, 52) * 3) % 3]];
        if (!d) continue;
        const along = 2 + Math.round(vhash(x + dx * 3, y + dy * 5, 53) * (T - 6));
        const px = dx ? (dx > 0 ? (x + 1) * T : x * T) : x * T + along;
        const py = dy ? (dy > 0 ? (y + 1) * T : y * T) : y * T + along;
        ctx.drawImage(d, Math.round(px - 6), Math.round(py - 10));
      }
    }
  }
}

// ── v20 1단계 · 다 자란 작물 높이 ──────────────────────
// 캐릭터 몸 52px 의 약 0.85배(44px). 칸 하단 가운데를 발밑에 맞춰 밭 흙이 밑에 보이게 합니다.
const CROP_H = 44;
function drawCrop(img, x, y) {
  if (!img) return;
  const dh = CROP_H;
  const dw = Math.max(1, Math.round((img.width * dh) / img.height));
  ctx.drawImage(img, Math.round(x * T + (T - dw) / 2), Math.round(y * T + T - dh), dw, dh);
}

export function drawGround(now) {
  const g = sceneGround();
  const x0 = Math.max(0, Math.floor(G.cam.x / T) - 1);
  const y0 = Math.max(0, Math.floor(G.cam.y / T) - 1);
  const x1 = Math.min(sceneW() - 1, Math.ceil((G.cam.x + VW / zoom) / T) + 1);
  const y1 = Math.min(sceneH() - 1, Math.ceil((G.cam.y + VH / zoom) / T) + 1);
  const wave = (Math.floor(now / 620) % 2) * 3;
  // 1패스 — 잔디·물·다리·절벽·마루 (돌길·광장·모래는 2패스에서 경계를 다듬어 그립니다)
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const ch = g[y][x];
      const plot = G.scene === 'farm' ? PLOT_MAP.get(key(x, y)) : null;
      const wild = !plot && isMap();
      switch (ch) {
        case ',':
          drawTile(TILES.grass, x, y);
          if (wild) {
            const d = DECOR && DECOR[2 + Math.floor(vhash(x, y, 31) * 3)];
            if (d) ctx.drawImage(d, x * T - 1, y * T - 2);
          }
          break;
        case ';':
          // 마른 풀 — 타일 색을 바꾸는 대신 마른 풀포기를 얹어 사각 경계가 보이지 않게
          drawTile(TILES.grass, x, y);
          if (wild && DECOR && DECOR[8]) {
            ctx.drawImage(DECOR[8], Math.round(x * T + vhash(x, y, 41) * 7), y * T + 2);
            if (vhash(x, y, 43) > 0.45) ctx.drawImage(DECOR[8], Math.round(x * T + vhash(x, y, 44) * 7), y * T + 5);
          }
          break;
        case ':': case '=': case 's': break;   // 2패스에서 그립니다
        case '~': drawTile(TILES.water, x, y, wave); break;
        case 'B':
          drawTile(TILES.bridge, x, y);
          // 다리 양쪽 난간 — 위/아래가 다리가 아닌 칸에만 기둥과 가로대를 얹습니다
          {
            const up = g[y - 1] && g[y - 1][x] === 'B';
            const dn = g[y + 1] && g[y + 1][x] === 'B';
            const railY = !up ? y * T : (!dn ? y * T + T - 3 : null);
            if (railY != null) {
              ctx.fillStyle = '#4b3524';
              ctx.fillRect(x * T, railY, T, 3);
              ctx.fillStyle = '#8a6a48';
              ctx.fillRect(x * T, railY, T, 1);
              ctx.fillStyle = '#5c422c';
              ctx.fillRect(x * T + 2, railY + 1, 2, 2);
              ctx.fillRect(x * T + T - 4, railY + 1, 2, 2);
            }
          }
          break;
        case '#': drawTile(TILES.cliff, x, y); break;
        // v23 — 꽃밭: 잔디 위에 꽃포기를 촘촘히 얹습니다(밟고 지나갈 수 있음).
        case '*': {
          drawTile(TILES.grass, x, y);
          if (!DECOR || DECOR.length < 5) break;
          const n = 4 + (vhash(x, y, 61) > 0.5 ? 1 : 0);
          for (let i = 0; i < n; i++) {
            const d = DECOR[[2, 3, 4][Math.floor(vhash(x * 7 + i, y * 5 + i * 3, 63) * 3) % 3]];
            if (!d) continue;
            const dx = Math.round(vhash(x + i * 3, y * 11 + i, 65) * (T - d.width));
            const dy = Math.round(vhash(x * 13 + i, y + i * 7, 67) * (T - d.height));
            ctx.drawImage(d, x * T + dx, y * T + dy);
          }
          break;
        }
        case 'f': drawTile(TILES.floor, x, y); break;
        case 'w': drawTile(TILES.wall, x, y); break;
        default:
          drawTile(TILES.grass, x, y);
          if (wild) decal(x, y, 71, 0, 0.13, 5);
      }
      // 농장 밭 표시
      if (plot) {
        drawTile(plot.watered ? TILES.watered : TILES.tilled, x, y);
        const held = !plot.item && G.cropHold && G.cropHold.length ? G.cropHold.find((h) => h.gx === x && h.gy === y && now < h.until) : null;
        if (held && CROP_ART[held.item]) drawCrop(CROP_ART[held.item][3], x, y);
        if (plot.item && CROP_ART[plot.item]) {
          const crop = CFG.crops[plot.item];
          const st = plot.ready ? 3 : plot.growth <= 0 ? 0 : plot.growth < crop.growDays - 1 ? 1 : 2;
          drawCrop(CROP_ART[plot.item][st], x, y);
          if (plot.ready) {
            const tw = (Math.sin(now / 260 + x + y) + 1) / 2;
            ctx.fillStyle = `rgba(255,255,200,${0.22 + tw * 0.3})`;
            ctx.fillRect(x * T + 6, y * T + 2, 2, 2);
            ctx.fillRect(x * T + 11, y * T + 6, 1, 1);
          }
        }
      }
    }
  }
  // 2패스 — 돌길·광장·모래: 이웃을 보고 모서리를 둥글게, 경계에 잔디 끝단을 얹습니다
  drawEdgeGround(x0, y0, x1, y1);
  // 집안 러그
  if (!isMap()) {
    const rx = 5 * T, ry = 5 * T;
    ctx.fillStyle = '#b4736a';
    ctx.fillRect(rx, ry, 4 * T, 2 * T);
    ctx.fillStyle = '#d9958a';
    ctx.fillRect(rx + 2, ry + 2, 4 * T - 4, 2 * T - 4);
    ctx.fillStyle = '#e8b5a8';
    ctx.fillRect(rx + 6, ry + 6, 4 * T - 12, 2 * T - 12);
  }
}
