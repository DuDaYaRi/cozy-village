// 포근한 마을 v8 — 도트 그래픽 생성기
// 모든 그림을 코드로 그려서 캔버스에 굽습니다. (imageSmoothingEnabled = false 로 확대)

export const T = 16;

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function px(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tile(fn, seed = 1) {
  const c = makeCanvas(T, T);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  fn(g, rng(seed));
  return c;
}

// ── 바닥 타일 ───────────────────────────────────────────
function grass(g, r) {
  px(g, 0, 0, T, T, '#4f8f3a');
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    const c = ['#5a9c44', '#478232', '#63a54c', '#3f7a2d'][Math.floor(r() * 4)];
    px(g, x, y, 1, 1, c);
  }
  for (let i = 0; i < 3; i++) {
    const x = 2 + Math.floor(r() * 12), y = 4 + Math.floor(r() * 10);
    px(g, x, y, 1, 3, '#3f7a2d');
    px(g, x + 1, y + 1, 1, 2, '#6bb054');
  }
}

function grassFlower(g, r) {
  grass(g, r);
  const cols = ['#f2e9d0', '#f0d24a', '#e8a2b8'];
  for (let i = 0; i < 2; i++) {
    const x = 3 + Math.floor(r() * 9), y = 3 + Math.floor(r() * 9);
    const c = cols[Math.floor(r() * cols.length)];
    px(g, x, y, 1, 1, c);
    px(g, x + 1, y, 1, 1, c);
    px(g, x, y + 1, 1, 1, c);
    px(g, x + 1, y + 1, 1, 1, c);
    px(g, x, y - 1, 2, 1, '#3f7a2d');
  }
}

function grassDry(g, r) {
  grass(g, r);
  for (let i = 0; i < 7; i++) {
    const x = 1 + Math.floor(r() * 14), y = 5 + Math.floor(r() * 10);
    px(g, x, y, 1, 3, '#a9a05c');
  }
}

function path(g, r) {
  px(g, 0, 0, T, T, '#b98f61');
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    px(g, x, y, 1, 1, ['#ab8256', '#c69c6d', '#a07850', '#cfa678'][Math.floor(r() * 4)]);
  }
  for (let i = 0; i < 3; i++) {
    const x = 2 + Math.floor(r() * 11), y = 2 + Math.floor(r() * 11);
    px(g, x, y, 2, 1, '#95704a');
    px(g, x, y + 1, 1, 1, '#95704a');
  }
}

function plaza(g, r) {
  px(g, 0, 0, T, T, '#a5a294');
  for (let y = 0; y < T; y += 8) {
    px(g, 0, y, T, 1, '#9a978a');
    const off = (y / 8) % 2 ? 0 : 8;
    for (let x = off; x < T; x += 16) px(g, x, y, 1, 8, '#9a978a');
  }
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(r() * T), y = Math.floor(r() * T);
    px(g, x, y, 1, 1, ['#b2af9f', '#97948a', '#8f8c80'][Math.floor(r() * 3)]);
  }
  // 돌 틈 이끼 · 작은 조약돌
  if (r() > 0.55) px(g, 3 + Math.floor(r() * 9), 3 + Math.floor(r() * 9), 2, 1, '#7f9a5a');
  if (r() > 0.5) px(g, 2 + Math.floor(r() * 10), 10 + Math.floor(r() * 4), 1, 1, '#c2bfae');
}

function plazaB(g, r) {
  px(g, 0, 0, T, T, '#9e9b8e');
  for (let x = 0; x < T; x += 8) {
    px(g, x, 0, 1, T, '#93907f');
    const off = (x / 8) % 2 ? 4 : 0;
    for (let y = off; y < T; y += 16) px(g, x, y, 8, 1, '#93907f');
  }
  for (let i = 0; i < 22; i++) px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, ['#aaa797', '#8e8b7f'][Math.floor(r() * 2)]);
}

function ellipseFill(g, cx, cy, rx, ry, color) {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
    if (w > 0) px(g, cx - w, cy + y, w * 2, 1, color);
  }
}

function drawFountain(g) {
  // 그림자
  ellipseFill(g, 24, 43, 20, 3, 'rgba(0,0,0,0.18)');
  // 돌 테두리
  ellipseFill(g, 24, 33, 21, 12, '#7d7d86');
  ellipseFill(g, 24, 31, 21, 12, '#a5a5ae');
  ellipseFill(g, 24, 30, 21, 11, '#b5b5be');
  // 물
  ellipseFill(g, 24, 31, 17, 8, '#2f6fb8');
  ellipseFill(g, 24, 30, 16, 7, '#3f7fbc');
  ellipseFill(g, 22, 28, 11, 4, '#4a8ede');
  px(g, 15, 28, 5, 1, '#6fb0e8');
  px(g, 28, 32, 6, 1, '#6fb0e8');
  px(g, 20, 34, 5, 1, '#579ede');
  // 기둥
  px(g, 21, 22, 6, 10, '#9a9aa6');
  px(g, 21, 22, 2, 10, '#b5b5be');
  ellipseFill(g, 24, 21, 6, 3, '#b5b5be');
  ellipseFill(g, 24, 20, 4, 2, '#c9c9d2');
  px(g, 23, 17, 2, 3, '#9cc4d8');
  // 물줄기 (네 방향)
  for (const [dx, dy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    for (let i = 1; i <= 9; i++) {
      const x = 24 + dx * i;
      const y = 18 + dy * Math.round(i * 0.7) + Math.round(i * i * 0.05);
      px(g, x, y, 1, 1, i > 6 ? '#8fc0e8' : '#b8dcf2');
    }
    px(g, 24 + dx * 10, 18 + dy * 7, 2, 1, '#d8ecf4');
  }
  // 물보라
  px(g, 16, 25, 2, 1, '#9cc4d8');
  px(g, 31, 27, 2, 1, '#9cc4d8');
}

function water(g, r, phase) {
  px(g, 0, 0, T, T, '#2f6fb8');
  for (let i = 0; i < 18; i++) {
    px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, ['#3a7ec8', '#28609f', '#4589d4'][Math.floor(r() * 3)]);
  }
  const shift = phase ? 3 : 0;
  for (let i = 0; i < 2; i++) {
    const y = (3 + i * 7 + shift) % 14;
    const x = (phase ? 2 : 6) + i * 3;
    px(g, x, y, 5, 1, '#6fb0e8');
    px(g, x + 2, y + 1, 3, 1, '#579ede');
  }
}

function sand(g, r) {
  px(g, 0, 0, T, T, '#d8c187');
  for (let i = 0; i < 34; i++) {
    px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, ['#cbad72', '#e5d29c', '#c0a066'][Math.floor(r() * 3)]);
  }
}

function bridge(g, r) {
  px(g, 0, 0, T, T, '#9a6b3f');
  for (let y = 0; y < T; y += 4) {
    px(g, 0, y, T, 1, '#7a5230');
    px(g, 0, y + 1, T, 1, '#ab7b4a');
  }
  for (let i = 0; i < 10; i++) px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, '#8a5f37');
}

function cliff(g, r) {
  px(g, 0, 0, T, T, '#4c4c56');
  for (let i = 0; i < 30; i++) {
    px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, ['#5c5c68', '#40404a', '#686874'][Math.floor(r() * 3)]);
  }
  px(g, 0, 0, T, 3, '#3a3a44');
  for (let i = 0; i < 4; i++) px(g, Math.floor(r() * 14), 1 + Math.floor(r() * 3), 2, 2, '#4f8f3a');
  px(g, 0, T - 2, T, 2, '#33333c');
}

function floorWood(g, r) {
  px(g, 0, 0, T, T, '#c8a06a');
  for (let y = 0; y < T; y += 5) {
    px(g, 0, y, T, 1, '#ab8452');
    px(g, 0, y + 1, T, 1, '#d6b17c');
  }
  for (let i = 0; i < 8; i++) px(g, Math.floor(r() * T), Math.floor(r() * T), 1, 1, '#b9915e');
}

function wallPaper(g, r) {
  px(g, 0, 0, T, T, '#eadcc0');
  for (let i = 0; i < 6; i++) {
    px(g, 2 + Math.floor(r() * 12), 2 + Math.floor(r() * 6), 1, 1, '#d6c4a2');
  }
  px(g, 0, 11, T, 1, '#b98f61');
  px(g, 0, 12, T, 4, '#a8794c');
  px(g, 0, 12, T, 1, '#8b6039');
}

function buildTilesCode() {
  return {
    grass: [tile(grass, 11), tile(grass, 23), tile(grass, 37)],
    flowers: tile(grassFlower, 51),
    dry: tile(grassDry, 67),
    path: [tile(path, 71), tile(path, 73)],
    plaza: tile(plaza, 79),
    plazaB: tile(plazaB, 81),
    water: [tile((g, r) => water(g, r, 0), 83), tile((g, r) => water(g, r, 1), 89)],
    sand: tile(sand, 97),
    bridge: tile(bridge, 101),
    cliff: tile(cliff, 103),
    floor: tile(floorWood, 107),
    wall: tile(wallPaper, 109),
    tilled: tile((g, r) => {
      px(g, 0, 0, T, T, '#6f4d31');
      for (let i = 0; i < 22; i++) {
        const x = Math.floor(r() * (T - 2)), y = Math.floor(r() * (T - 1));
        px(g, x, y, 2, 1, ['#674730', '#7a5636', '#5f4128', '#6a4a2e'][Math.floor(r() * 4)]);
        if (r() > 0.6) px(g, x, y + 1, 1, 1, '#5b3d26');
      }
      for (let i = 0; i < 5; i++) px(g, 1 + Math.floor(r() * 13), 2 + Math.floor(r() * 12), 1, 1, '#8a6440');
    }, 113),
    watered: tile((g, r) => {
      px(g, 0, 0, T, T, '#4a3120');
      for (let i = 0; i < 20; i++) {
        const x = Math.floor(r() * (T - 2)), y = Math.floor(r() * (T - 1));
        px(g, x, y, 2, 1, ['#452d1d', '#533722', '#3d2718'][Math.floor(r() * 3)]);
      }
      px(g, 4, 3, 1, 1, '#6f93a8');
      px(g, 11, 9, 1, 1, '#6f93a8');
      px(g, 7, 12, 1, 1, '#5f8398');
    }, 127),
  };
}

function blob(g, cx, cy, r, color) {
  for (let y = -r; y <= r; y++) {
    const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    if (w > 0) px(g, cx - w, cy + y, w * 2, 1, color);
  }
}

function drawTree(g, blossom, S = 1) {
  // 32×44 기준 도안을 S 배로 그립니다 (v10: 나무 46×64)
  const q = (v) => Math.round(v * S);
  const w = q(32), h = q(44);
  const offX = Math.round((w - 32) / 2);
  const offY = h - 44;
  const px2 = (x, y, pw, ph, c) => px(g, x + offX, y + offY, pw, ph, c);
  const trunk = '#7a5230';
  px2(q(13), q(26), Math.max(4, q(7)), q(17), trunk);
  px2(q(13), q(26), Math.max(2, q(3)), q(17), '#8a6038');
  px2(q(16), q(26), Math.max(2, q(4)), q(17), '#6b4526');
  px2(q(12), q(40), q(9), Math.max(2, q(3)), '#5e3f24');
  px2(q(9), q(42), q(15), Math.max(2, q(2)), '#5e3f24');
  const leaf = blossom ? ['#c98da1', '#e3a3b6', '#f0bccb', '#f7d3dd'] : ['#356e2a', '#3f7f32', '#4f9a3d', '#63ad4a'];
  const blob2 = (cx, cy, rad, c) => blob(g, cx + offX, cy + offY, rad, c);
  for (const [x, y, rad] of [[16, 15, 11], [7, 19, 8], [25, 19, 8], [13, 7, 8], [23, 25, 7], [8, 27, 6]]) {
    blob2(q(x), q(y), q(rad), leaf[0]);
  }
  for (const [x, y, rad] of [[16, 14, 9], [7, 18, 6], [24, 18, 6], [13, 7, 6], [22, 24, 5]]) {
    blob2(q(x), q(y), q(rad), leaf[1]);
  }
  for (const [x, y, rad] of [[13, 11, 5], [6, 16, 3], [21, 14, 4], [22, 21, 3], [10, 23, 3]]) {
    blob2(q(x), q(y), q(rad), leaf[2]);
  }
  px2(q(11), q(6), q(4), Math.max(1, q(2)), leaf[3]);
  px2(q(8), q(13), q(3), Math.max(1, q(2)), leaf[3]);
  px2(q(21), q(12), q(3), Math.max(1, q(2)), leaf[3]);
  px2(q(15), q(20), Math.max(1, q(2)), Math.max(1, q(2)), leaf[3]);
  px2(q(3), q(33), 1, 1, leaf[1]);
  px2(q(27), q(30), 1, 1, leaf[1]);
}

function drawRock(g) {
  px(g, 2, 4, 12, 8, '#7d7d86');
  px(g, 3, 2, 10, 3, '#8d8d96');
  px(g, 1, 7, 2, 4, '#6b6b74');
  px(g, 12, 8, 3, 4, '#6b6b74');
  px(g, 4, 3, 4, 2, '#a5a5ae');
  px(g, 9, 6, 3, 1, '#babac2');
  px(g, 3, 11, 10, 1, '#5c5c64');
}

function drawWeed(g) {
  px(g, 7, 6, 2, 6, '#3f7a2d');
  px(g, 4, 3, 1, 8, '#4f8f3a');
  px(g, 5, 3, 1, 3, '#63a54c');
  px(g, 10, 2, 1, 8, '#4f8f3a');
  px(g, 11, 2, 1, 3, '#63a54c');
  px(g, 2, 6, 4, 1, '#57a03f');
  px(g, 11, 5, 4, 1, '#57a03f');
  px(g, 3, 12, 11, 1, '#356e2a');
}

function drawBranch(g) {
  px(g, 2, 8, 12, 2, '#8a5f37');
  px(g, 3, 7, 9, 1, '#a3764a');
  px(g, 4, 4, 2, 4, '#8a5f37');
  px(g, 10, 2, 1, 6, '#7a5230');
  px(g, 11, 2, 3, 1, '#8a5f37');
}

function drawStump(g) {
  px(g, 4, 7, 8, 7, '#7a5230');
  px(g, 4, 7, 8, 2, '#a3764a');
  px(g, 6, 8, 4, 1, '#8a5f37');
  px(g, 3, 13, 10, 1, '#5e3f24');
}

function drawBin(g) {
  const c = makeCanvas(20, 20);
  const x = c.getContext('2d');
  px(x, 1, 6, 18, 13, '#8a5f37');
  px(x, 1, 6, 18, 2, '#a3764a');
  px(x, 2, 8, 16, 10, '#9a6b3f');
  for (let y = 9; y < 18; y += 3) px(x, 2, y, 16, 1, '#7a5230');
  px(x, 0, 2, 20, 4, '#b98f61');
  px(x, 0, 2, 20, 1, '#d6b17c');
  px(x, 0, 5, 20, 1, '#7a5230');
  px(x, 8, 3, 4, 2, '#5e3f24');
  px(x, 1, 18, 18, 2, '#5e3f24');
  return c;
}

function drawBed(g) {
  px(g, 1, 1, 14, 30, '#8a5f37');
  px(g, 2, 3, 12, 26, '#e9e2d2');
  px(g, 3, 5, 10, 6, '#f7f3e7');
  px(g, 2, 12, 12, 15, '#c96f6f');
  px(g, 2, 12, 12, 1, '#e09393');
  px(g, 1, 27, 14, 3, '#6b4526');
  for (let x = 2; x < 14; x += 3) px(g, x, 14, 1, 11, '#b45f5f');
}

function drawHouse(g, colors, wpx, hpx, doorX, shop) {
  // 80px 기준 설계를 hpx 에 맞춰 키웁니다 (v10: 집 96×112, 주민 집 80×96)
  const k = hpx / 80;
  const r = (v) => Math.round(v * k);
  // 지붕
  const roofH = Math.round(hpx * 0.55);
  for (let y = r(6); y < roofH; y++) {
    const t = (y - r(6)) / (roofH - r(6));
    const half = Math.round((wpx * 0.28) + t * (wpx * 0.21));
    const x0 = Math.round(wpx / 2 - half);
    const x1 = Math.round(wpx / 2 + half);
    px(g, x0, y, x1 - x0, 1, colors.roof);
    if (y % Math.max(4, r(5)) === 0) px(g, x0, y, x1 - x0, 1, colors.roofDark);
  }
  // 지붕 테두리
  px(g, 2, roofH - r(3), wpx - 4, r(3), colors.roofDark);
  px(g, 2, roofH - r(4), wpx - 4, 1, colors.roofLight);
  // 굴뚝
  px(g, r(12), 0, r(8), r(10), '#9a6b5c');
  px(g, r(11), 0, r(10), r(2), '#7a4f42');
  px(g, r(14), r(4), r(4), r(4), '#5e3f24');
  // 벽
  const wallY = roofH;
  const wallH = hpx - wallY - r(2);
  px(g, 3, wallY, wpx - 6, wallH, colors.wall);
  px(g, 3, wallY, wpx - 6, r(3), colors.wallDark);
  for (let x = r(6); x < wpx - r(6); x += r(12)) px(g, x, wallY + r(3), 1, wallH, colors.wallDark);
  // 창문
  const ww = r(14), wh = r(12);
  const win = (wx) => {
    px(g, wx, wallY + r(8), ww, wh, '#4a6b8a');
    px(g, wx + 1, wallY + r(8) + 1, ww - 2, wh - 2, '#9cc4d8');
    px(g, wx + Math.round(ww / 2) - 1, wallY + r(8) + 1, 2, wh - 2, '#4a6b8a');
    px(g, wx + 1, wallY + r(8) + Math.round(wh / 2) + 1, ww - 2, 2, '#4a6b8a');
    px(g, wx + 2, wallY + r(8) + 2, r(4), 2, '#d8ecf4');
  };
  win(r(8));
  win(wpx - r(8) - ww);
  // 문 — 사람이 드나들 수 있는 크기(문 높이 = hpx의 40%)
  const dx = Math.round((doorX + 0.5) * 16 - r(8));
  const dy = hpx - Math.round(hpx * 0.4);
  const dw = r(17), dh = hpx - dy;
  px(g, dx - 1, dy - 1, dw + 2, dh + 1, colors.wallDark);
  px(g, dx, dy, dw, dh, shop ? '#7a5230' : '#8a5f37');
  px(g, dx + 1, dy + 2, dw - 2, dh - 2, shop ? '#9a6b3f' : '#a3764a');
  px(g, dx + 2, dy + 3, r(6), r(8), shop ? '#b98f61' : '#c8a06a');
  px(g, dx + dw - r(7), dy + 3, r(5), r(8), shop ? '#b98f61' : '#c8a06a');
  px(g, dx + dw - r(5), dy + dh - r(14), 2, 2, '#e8c24a');
  // 계단
  px(g, dx - r(2), hpx - r(3), dw + r(4), r(3), '#a5a294');
  if (shop) {
    // 차양
    const ay = wallY + r(3);
    const stripe = r(8);
    for (let x = 3; x < wpx - 3; x += stripe) {
      px(g, x, ay, stripe, r(6), (Math.floor(x / stripe)) % 2 ? '#e8e2d0' : '#c9574a');
    }
    px(g, 3, ay + r(6), wpx - 6, r(2), '#8a3f36');
    // 간판
    px(g, wpx / 2 - r(20), ay + r(10), r(40), r(13), '#8a5f37');
    px(g, wpx / 2 - r(18), ay + r(12), r(36), r(9), '#e8d5b0');
    px(g, wpx / 2 - r(12), ay + r(14), r(6), r(5), '#4f9a3d');
    px(g, wpx / 2 - r(4), ay + r(14), r(8), r(5), '#c79a5c');
    px(g, wpx / 2 + r(6), ay + r(14), r(6), r(5), '#d94b46');
  }
}

function drawNpcHouse(g, wpx, hpx, doorX) {
  drawHouse(g, {
    roof: '#7d6f9a', roofDark: '#5f5478', roofLight: '#9a8cb5',
    wall: '#e8d5b0', wallDark: '#b08d5e',
  }, wpx, hpx, doorX, false);
}

function drawLamp(g) {
  px(g, 6, 10, 4, 14, '#4a4a52');
  px(g, 4, 8, 8, 3, '#3a3a44');
  px(g, 3, 1, 10, 7, '#3a3a44');
  px(g, 4, 2, 8, 5, '#f2d67a');
  px(g, 5, 3, 6, 3, '#fff2b8');
  px(g, 2, 0, 12, 1, '#2f2f38');
}

function drawBench(g) {
  px(g, 1, 4, 30, 3, '#a3764a');
  px(g, 1, 7, 30, 2, '#8a5f37');
  px(g, 3, 9, 3, 5, '#6b4526');
  px(g, 26, 9, 3, 5, '#6b4526');
}

function drawPot(g) {
  px(g, 2, 5, 10, 8, '#c9795a');
  px(g, 2, 4, 10, 2, '#d98a6a');
  px(g, 3, 12, 8, 1, '#a05a42');
  px(g, 4, 1, 2, 4, '#4f9a3d');
  px(g, 8, 0, 2, 5, '#4f9a3d');
  px(g, 5, 2, 2, 2, '#e8a2b8');
  px(g, 9, 1, 2, 2, '#f0d24a');
}

function drawStall(g) {
  // 바닥 그림자
  px(g, 1, 28, 30, 3, 'rgba(0,0,0,0.16)');
  // 카운터
  px(g, 2, 16, 28, 12, '#a3764a');
  px(g, 2, 16, 28, 2, '#c69c6d');
  px(g, 2, 24, 28, 4, '#7a5230');
  for (let x = 4; x < 28; x += 5) px(g, x, 18, 1, 6, '#8a5f37');
  // 기둥
  px(g, 2, 6, 2, 12, '#8a5f37');
  px(g, 28, 6, 2, 12, '#8a5f37');
  // 차양
  for (let x = 0; x < 32; x += 4) px(g, x, 2, 4, 7, (x / 4) % 2 ? '#e8e2d0' : '#c9574a');
  px(g, 0, 9, 32, 2, '#8a3f36');
  px(g, 1, 1, 30, 1, '#8a3f36');
  // 진열
  px(g, 4, 12, 5, 4, '#c79a5c');
  px(g, 10, 12, 4, 4, '#d94b46');
  px(g, 15, 12, 5, 4, '#e8c24a');
  px(g, 21, 12, 5, 4, '#4f9a3d');
  px(g, 4, 11, 5, 1, '#e0c28a');
  px(g, 10, 11, 4, 1, '#b8383a');
  px(g, 15, 11, 5, 1, '#f7dc7a');
  px(g, 21, 11, 5, 1, '#63ad4a');
}

function drawSign(g) {
  px(g, 7, 8, 2, 8, '#7a5230');
  px(g, 1, 1, 14, 9, '#a3764a');
  px(g, 2, 2, 12, 7, '#d6b17c');
  px(g, 3, 4, 10, 1, '#8a5f37');
  px(g, 3, 6, 7, 1, '#8a5f37');
}

function drawPost(g) {
  px(g, 2, 2, 2, 12, '#8a5f37');
  px(g, 1, 0, 4, 2, '#a3764a');
}

function drawScarecrow(g) {
  px(g, 7, 12, 2, 16, '#7a5230');
  px(g, 2, 14, 12, 2, '#8a5f37');
  px(g, 3, 13, 2, 4, '#c9a03a');
  px(g, 11, 13, 2, 4, '#c9a03a');
  px(g, 4, 6, 8, 7, '#b98f61');
  px(g, 4, 6, 8, 2, '#d6b17c');
  px(g, 3, 8, 10, 2, '#8a5f37');
  px(g, 5, 4, 6, 3, '#e0c28a');
  px(g, 2, 3, 12, 2, '#d8b06a');
  px(g, 5, 0, 6, 3, '#c9a03a');
  px(g, 5, 9, 2, 1, '#3a2a22');
  px(g, 9, 9, 2, 1, '#3a2a22');
  px(g, 6, 11, 4, 1, '#8a5f37');
  px(g, 3, 17, 2, 3, '#c9a03a');
  px(g, 11, 17, 2, 3, '#c9a03a');
  px(g, 6, 28, 4, 1, 'rgba(0,0,0,0.2)');
}

function drawHay(g) {
  px(g, 1, 4, 14, 10, '#d8b06a');
  px(g, 1, 4, 14, 2, '#e8c98a');
  for (let y = 6; y < 14; y += 3) px(g, 2, y, 12, 1, '#b8934e');
  px(g, 4, 5, 1, 9, '#c9a35c');
  px(g, 9, 5, 1, 9, '#c9a35c');
  px(g, 1, 13, 14, 1, '#a5823f');
}

function drawCropSprite(crop, stage, id) {
  const c = makeCanvas(16, 16);
  const g = c.getContext('2d');
  const leaf = crop.leaf;
  const leafD = shadeColor(leaf, -28);
  const leafL = shadeColor(leaf, 24);
  const stem = '#3f6a2e';

  // 흙 그림자
  g.fillStyle = 'rgba(40,26,14,0.18)';
  g.fillRect(4, 13, 8, 2);

  const bush = () => {
    px(g, 6, 4, 2, 9, stem);
    px(g, 3, 5, 3, 3, leafD);
    px(g, 3, 5, 2, 2, leaf);
    px(g, 10, 6, 3, 3, leafD);
    px(g, 10, 6, 2, 2, leafL);
    px(g, 4, 8, 3, 3, leaf);
    px(g, 9, 9, 3, 3, leafL);
    px(g, 5, 10, 2, 2, leafD);
  };

  if (stage === 0) {
    px(g, 7, 9, 2, 4, stem);
    px(g, 5, 7, 3, 2, leaf);
    px(g, 5, 7, 2, 1, leafL);
    px(g, 9, 8, 3, 2, leafD);
    px(g, 8, 12, 4, 1, '#3b2a1c');
  } else if (stage === 1) {
    px(g, 7, 6, 2, 7, stem);
    px(g, 4, 6, 3, 3, leaf);
    px(g, 4, 6, 2, 2, leafL);
    px(g, 10, 4, 3, 3, leaf);
    px(g, 5, 9, 3, 2, leafD);
    px(g, 10, 9, 3, 2, leafL);
    px(g, 5, 12, 7, 1, '#3b2a1c');
  } else if (stage === 2) {
    bush();
    px(g, 6, 2, 4, 3, leaf);
    px(g, 6, 2, 3, 1, leafL);
  } else {
    bush();
    const rows = (y0, list, color, light, dark) => {
      list.forEach(([x, w], i) => {
        px(g, x, y0 + i, w, 1, color);
        if (w > 2) {
          px(g, x, y0 + i, 1, 1, light);
          px(g, x + w - 1, y0 + i, 1, 1, dark);
        }
      });
    };
    if (id === 'turnip') {
      // 잎 아래로 둥근 무
      px(g, 5, 6, 6, 2, leaf);
      px(g, 7, 4, 3, 2, leafL);
      px(g, 4, 7, 2, 2, leafD);
      px(g, 10, 7, 2, 2, leafD);
      rows(8, [[6, 4], [5, 6], [4, 8], [4, 8], [5, 6], [6, 4]], '#efe2cc', '#fbf4e6', '#d2c2a8');
      px(g, 7, 8, 2, 1, '#c3b198');
      px(g, 6, 13, 4, 1, 'rgba(59,42,28,0.45)');
    } else if (id === 'potato') {
      px(g, 5, 5, 5, 3, leaf);
      px(g, 6, 4, 3, 2, leafL);
      px(g, 10, 7, 2, 2, leafD);
      rows(9, [[6, 4], [4, 8], [4, 8], [5, 7], [7, 3]], '#b98a52', '#d3a771', '#8f6537');
      px(g, 6, 10, 2, 1, '#7d5730');
      px(g, 9, 11, 1, 1, '#7d5730');
      px(g, 7, 13, 5, 1, 'rgba(59,42,28,0.4)');
    } else if (id === 'strawberry') {
      px(g, 4, 7, 3, 2, leaf);
      px(g, 9, 7, 3, 2, leafD);
      px(g, 7, 6, 2, 2, leafL);
      rows(8, [[5, 6], [4, 8], [4, 8], [5, 6], [6, 4], [7, 2]], '#d94b46', '#f0776f', '#a53036');
      px(g, 6, 8, 1, 1, '#ffe0a0');
      px(g, 9, 9, 1, 1, '#ffe0a0');
      px(g, 7, 11, 1, 1, '#ffe0a0');
      px(g, 8, 12, 4, 1, 'rgba(59,42,28,0.4)');
    } else {
      // 옥수수 — 잎에 싸인 긴 이삭
      px(g, 3, 7, 2, 8, leafD);
      px(g, 11, 5, 2, 9, leaf);
      px(g, 2, 5, 2, 5, leaf);
      px(g, 6, 2, 4, 1, '#c9a03a');
      px(g, 6, 3, 4, 10, '#e8c24a');
      px(g, 6, 3, 1, 10, '#f7dc7a');
      px(g, 9, 3, 1, 10, '#c9a03a');
      for (let y = 4; y < 13; y += 2) px(g, 6, y, 4, 1, '#d3ab3f');
      px(g, 7, 13, 4, 1, 'rgba(59,42,28,0.4)');
    }
  }
  return c;
}

function buildObjectsCode() {
  const tree = makeCanvas(46, 64);
  drawTree(tree.getContext('2d'), false, 1.45);
  const blossom = makeCanvas(46, 64);
  drawTree(blossom.getContext('2d'), true, 1.45);
  const rock = makeCanvas(16, 14); drawRock(rock.getContext('2d'));
  const weed = makeCanvas(16, 14); drawWeed(weed.getContext('2d'));
  const branch = makeCanvas(16, 12); drawBranch(branch.getContext('2d'));
  const stump = makeCanvas(16, 14); drawStump(stump.getContext('2d'));
  const bin = drawBin();
  const bed = makeCanvas(16, 32); drawBed(bed.getContext('2d'));
  const lamp = makeCanvas(16, 16); drawLamp(lamp.getContext('2d'));
  const bench = makeCanvas(32, 14); drawBench(bench.getContext('2d'));
  const pot = makeCanvas(14, 14); drawPot(pot.getContext('2d'));
  const sign = makeCanvas(16, 16); drawSign(sign.getContext('2d'));
  const post = makeCanvas(6, 14); drawPost(post.getContext('2d'));
  const scarecrow = makeCanvas(16, 30); drawScarecrow(scarecrow.getContext('2d'));
  const fountain = makeCanvas(48, 48); drawFountain(fountain.getContext('2d'));
  const stall = makeCanvas(32, 32); drawStall(stall.getContext('2d'));
  const hay = makeCanvas(16, 15); drawHay(hay.getContext('2d'));

  const houseRed = makeCanvas(96, 112);
  drawHouse(houseRed.getContext('2d'), {
    roof: '#b0463c', roofDark: '#8a352d', roofLight: '#c9574a',
    wall: '#e8d5b0', wallDark: '#b08d5e',
  }, 96, 112, 2, false);
  const houseBlue = makeCanvas(96, 112);
  drawHouse(houseBlue.getContext('2d'), {
    roof: '#4a6fa8', roofDark: '#36527f', roofLight: '#5f86b8',
    wall: '#e8d5b0', wallDark: '#b08d5e',
  }, 96, 112, 2, false);
  const shop = makeCanvas(96, 112);
  drawHouse(shop.getContext('2d'), {
    roof: '#7d6f9a', roofDark: '#5f5478', roofLight: '#9a8cb5',
    wall: '#e0c9a0', wallDark: '#a8895e',
  }, 96, 112, 2, true);
  const npcHouse = makeCanvas(80, 96);
  drawNpcHouse(npcHouse.getContext('2d'), 80, 96, 2);

  return {
    tree, blossom, rock, weed, branch, stump, bin, bed, lamp, bench, pot, sign, post, scarecrow, hay, fountain, stall,
    houseRed, houseBlue, shop, npcHouse,
  };
}

// ── v13 코지 톤 월드 에셋 (실제 픽셀 아트 PNG) ──────────────
// `scripts/build_cozy_world.py` 가 `images` 원화를 게임 픽셀 크기로 구워 둔 PNG 를 읽습니다.
// 바닥은 256×256 무봉제 주기 시트라, (x%16, y%16) 칸을 이어 그리면 타일 격자가 보이지 않습니다.
// 로드에 실패한 자리는 코드 판(v9) 그림이 그대로 남습니다.
const WORLD_VERSION = 'v17';
const WORLD_BASE = '/assets/world/';
const WORLD_GROUND = {
  grass: 'ground/grass.png',
  dry: 'ground/grass_dry.png',
  path: 'ground/path.png',
  plaza: 'ground/plaza.png',
  water: 'ground/water.png',
  sand: 'ground/sand.png',
  bridge: 'ground/bridge.png',
  cliff: 'ground/cliff.png',
  floor: 'ground/floor.png',
  wall: 'ground/wall.png',
  tilled: 'ground/tilled.png',
  watered: 'ground/watered.png',
};
const WORLD_DECOR = ['tuft', 'clover', 'flower_white', 'flower_pink',
  'flower_yellow', 'pebbles', 'leaves', 'twig', 'dry_tuft'];
const WORLD_OBJS = {
  tree: 'objs/tree.png', blossom: 'objs/blossom.png',
  rock: 'objs/rock.png', weed: 'objs/weed.png', branch: 'objs/branch.png', stump: 'objs/stump.png',
  bin: 'objs/bin.png', bed: 'objs/bed.png', lamp: 'objs/lamp.png', bench: 'objs/bench.png',
  pot: 'objs/pot.png', sign: 'objs/sign.png', post: 'objs/post.png',
  scarecrow: 'objs/scarecrow.png', hay: 'objs/hay.png',
  fountain: 'objs/fountain.png', stall: 'objs/stall.png',
  houseRed: 'objs/house_red.png', houseBlue: 'objs/house_blue.png',
  shop: 'objs/shop.png', npcHouse: 'objs/npc_house.png',
  npcHouseB: 'objs/npc_house_b.png', npcHouseC: 'objs/npc_house_c.png',
  // v17
  hall: 'objs/hall.png', hallRuin: 'objs/hall_ruin.png', board: 'objs/board.png', jar: 'objs/jar.png',
};
const WORLD_ICONS = ['hoe', 'water', 'axe', 'pickaxe', 'scythe', 'seeds', 'hand', 'wood',
  'stone', 'fiber', 'bread', 'coffee', 'turnip', 'potato', 'strawberry', 'corn',
  // v17 — 낚싯대 · 물고기 8종 · 절임 4종
  'rod', 'fish1', 'fish2', 'fish3', 'fish4', 'fish5', 'fish6', 'fish7', 'fish8',
  'pickle-turnip', 'pickle-potato', 'pickle-strawberry', 'pickle-corn'];

function worldUrl(rel) { return `${WORLD_BASE}${rel}?v=${WORLD_VERSION}`; }

function toCanvas(img) {
  const c = makeCanvas(img.width, img.height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  return c;
}

async function loadWorldImage(rel) {
  try {
    return toCanvas(await loadImage(worldUrl(rel)));
  } catch (err) {
    console.warn('[world] 에셋 로드 실패, 코드 판 유지:', rel, err.message);
    return null;
  }
}

export async function buildTiles() {
  const code = buildTilesCode();
  const one = (c) => ({ img: c, n: 1 });
  const set = {
    grass: one(code.grass[0]),
    dry: one(code.dry),
    path: one(code.path[0]),
    plaza: one(code.plaza),
    water: one(code.water[0]),
    sand: one(code.sand),
    bridge: one(code.bridge),
    cliff: one(code.cliff),
    floor: one(code.floor),
    wall: one(code.wall),
    tilled: one(code.tilled),
    watered: one(code.watered),
  };
  // 256×256 주기 시트 — n = 시트 한 변의 타일 수(16)
  await Promise.all(Object.entries(WORLD_GROUND).map(async ([key, rel]) => {
    const img = await loadWorldImage(rel);
    if (img) set[key] = { img, n: Math.max(1, Math.round(img.width / T)) };
  }));
  return set;
}

// 바닥에 흩뿌리는 작은 디테일(풀포기·들꽂·조약돌·낙엽)
export async function buildDecor() {
  const slots = new Array(WORLD_DECOR.length).fill(null);
  await Promise.all(WORLD_DECOR.map(async (id, i) => {
    const img = await loadWorldImage(`decor/${id}.png`);
    if (img) slots[i] = img;
  }));
  return slots.filter(Boolean);
}

export async function buildObjects() {
  const set = buildObjectsCode();
  await Promise.all(Object.entries(WORLD_OBJS).map(async ([key, rel]) => {
    const img = await loadWorldImage(rel);
    if (img) set[key] = img;
  }));
  return set;
}

export async function buildIcons() {
  const set = buildIconsCode();
  await Promise.all(WORLD_ICONS.map(async (id) => {
    const img = await loadWorldImage(`icons/${id}.png`);
    if (img) set[id] = img;
  }));
  return set;
}

export async function buildCrops(crops) {
  const set = buildCropsCode(crops);
  await Promise.all(Object.keys(crops).map(async (id) => {
    const imgs = await Promise.all([0, 1, 2, 3].map((st) => loadWorldImage(`crops/${id}_${st}.png`)));
    if (imgs.every(Boolean)) set[id] = imgs;
  }));
  return set;
}

// ── 캐릭터 (v10 · IMG_2426 화풍 실제 이미지 시트) ────────────────────
// 캐릭터는 코드로 찍지 않고, `images` 로 만든 3행(정면·후면·좌측)×4프레임 PNG 시트를
// 그대로 잘라 씁니다. 시트는 셀 48×56, 발바닥 y=55 · 머리 중심 x=24 로 맞춰져 있고,
// 우측(right)은 좌측 프레임을 좌우 반전해 만듭니다(방향이 어긋날 수 없게).
export const CHAR_W = 64;
export const CHAR_H = 80;

const CHAR_FILES = { boy: 'yujun', girl: 'jieun', dal: 'dal', momo: 'momo', bori: 'bori' };
const CHAR_ACTION_FILES = { boy: 'yujun-action', girl: 'jieun-action' };
const CHAR_DIRS = ['down', 'up', 'left'];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`이미지 로드 실패: ${src}`));
    img.src = src;
  });
}

function sliceSheet(img, framesPerRow = 4) {
  const out = {};
  for (let r = 0; r < CHAR_DIRS.length; r++) {
    const frames = [];
    for (let f = 0; f < framesPerRow; f++) {
      const c = makeCanvas(CHAR_W, CHAR_H);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(img, f * CHAR_W, r * CHAR_H, CHAR_W, CHAR_H, 0, 0, CHAR_W, CHAR_H);
      frames.push(c);
    }
    out[CHAR_DIRS[r]] = frames;
  }
  out.right = out.left.map(mirrorCanvas);   // 우측 = 좌측의 정확한 좌우 반전
  return out;
}

// v12 — 도구 사용 3프레임(준비 · 휘두름 · 마무리).
// 3행 × 3프레임 시트를 읽고, 우측은 좌측의 정확한 거울상으로 만듭니다.
function sliceAction(img) {
  const out = {};
  for (let r = 0; r < CHAR_DIRS.length; r++) {
    const frames = [];
    for (let f = 0; f < 3; f++) {
      const c = makeCanvas(CHAR_W, CHAR_H);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(img, f * CHAR_W, r * CHAR_H, CHAR_W, CHAR_H, 0, 0, CHAR_W, CHAR_H);
      frames.push(c);
    }
    out[CHAR_DIRS[r]] = frames;
  }
  out.right = out.left.map(mirrorCanvas);
  return out;
}

// ── v19 선택 에셋 목록 ─────────────────────────────────
// 아직 그림이 없는 새 에셋(콩이 걷기 시트 · 초상화 · 이야기 장식)은 이 목록에 적힌 것만 불러옵니다.
// 없는 파일을 무작정 요청하면 404 가 콘솔 오류로 남으니, 그림을 넣을 때 목록에도 이름을 더합니다.
//   public/assets/v19-assets.json → { "chars": ["kong"], "portraits": ["dal", ...], "objs": ["mailbox", ...] }
let optionalAssets = null;
export async function loadOptionalAssets() {
  if (optionalAssets) return optionalAssets;
  try {
    const r = await fetch('/assets/v19-assets.json', { cache: 'no-cache' });
    const j = r.ok ? await r.json() : {};
    optionalAssets = { chars: j.chars || [], portraits: j.portraits || [], objs: j.objs || [] };
  } catch {
    optionalAssets = { chars: [], portraits: [], objs: [] };
  }
  return optionalAssets;
}

// v19 — 새 주민 걷기 시트 public/assets/npcs/{id}.png (기존 CHAR_FILES 와 같은 규격: 64×80 칸, 3방향(아래·위·왼쪽, 오른쪽은 뒤집기)×4프레임 = 256×240).
// 목록(v19-assets.json chars)에 없거나 불러오기 실패면 코드 판(buildCodeChar)으로 대체.
const NEW_CHAR_FILES = { kong: 'kong' };

export async function buildChars() {
  const sets = {};
  const opt = await loadOptionalAssets();
  await Promise.all(Object.entries(NEW_CHAR_FILES).map(async ([key, file]) => {
    if (!opt.chars.includes(file)) { sets[key] = buildCodeChar(key); return; }
    try {
      const img = await loadImage(`/assets/npcs/${file}.png?v=19`);
      if (img.width !== CHAR_W * 4 || img.height !== CHAR_H * CHAR_DIRS.length) throw new Error(`규격 ${img.width}×${img.height} (256×240 필요)`);
      sets[key] = sliceSheet(img);
    } catch (err) {
      console.warn('[chars] 시트 로드 실패, 코드 판으로 대체:', key, err.message);
      sets[key] = buildCodeChar(key);
    }
  }));
  await Promise.all(Object.entries(CHAR_FILES).map(async ([key, file]) => {
    try {
      const img = await loadImage(`/assets/chars/${file}.png?v=16`);
      sets[key] = sliceSheet(img);
    } catch (err) {
      console.warn('[chars] 시트 로드 실패, 코드 판으로 대체:', key, err);
      sets[key] = buildCodeChar(key);
    }
  }));
  // 도구 사용 액션 시트 (v12). 없으면 보행 프레임을 그대로 씁니다.
  await Promise.all(Object.entries(CHAR_ACTION_FILES).map(async ([key, file]) => {
    try {
      const img = await loadImage(`/assets/chars/${file}.png?v=16`);
      if (sets[key]) sets[key].action = sliceAction(img);
    } catch (err) {
      console.warn('[chars] 액션 시트 로드 실패, 보행 프레임으로 대체:', key, err.message);
    }
  }));
  return sets;
}

// ── 예비용 코드 판 (v9 · 16×30) — 시트 로드가 실패했을 때만 씁니다 ──────
// IMG_2424(남자)·IMG_2425(여자) 레퍼런스의 픽셀 그리드를 그대로 옮긴 판입니다.
//  · 남자: 머리 12px + 몸 14px (레퍼런스 윗줄 1·3·4번) — 얼굴 6px
//  · 여자: 머리 16px + 몸 14px (레퍼런스 1·2·5번) — 얼굴 8px, 큰 눈
//  · 목 1px · 다리 3px 두 줄 + 가운데 2px 틈 · 입 픽셀 없음 · 눈 2×2(흰자+눈동자)
//  · 외곽선은 실루엣 바깥 1px에만 (v8처럼 한 겹 더 키우지 않습니다)
// 좌표는 외곽선 안쪽 기준(y1~y28)이고, 외곽선이 바깥 1px을 채웁니다.
export const CODE_CHAR_W = 16;
export const CODE_CHAR_H = 30;

const CW = CODE_CHAR_W, CH = CODE_CHAR_H;
const NECK = 11;        // 11 · 어깨 윗줄 + 목
const SH = 11;          // 11 · 어깨
const HEM = 20;         // 20 · 상의 밑단
const LEG_TOP = 21;     // 21 · 바지 시작
const LEG_END = 27;     // 27 · 바지 끝
const SHOE_TOP = 28;    // 28 · 신발 2줄
const BASE = 29;        // 29 · 발바닥(마지막 줄)
const EYE_Y = 7;                  // 눈 첫 줄 (7~8)
const LEG_X = [5, 9];             // 다리 시작 x (폭 2px · 가운데 2px 틈)
const SKIN = '#f6d9c0';           // 손 아이콘 등에 쓰는 기본 살색

function shadeColor(hex, amt) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// 픽셀판 — 칸마다 [색, 그 부위의 가장 어두운 톤]을 기억해 두었다가
// 실루엣 바깥 한 칸에 그 어두운 톤으로 1px 테두리를 두릅니다.
// soft 칸(바지·신발)은 테두리를 만들지 않습니다. 그래야 다리 사이 틈이 살아납니다.
class Sheet {
  constructor(w = CW, h = CH) {
    this.w = w; this.h = h;
    this.c = new Array(w * h).fill(null);
    this.e = new Array(w * h).fill(null);
    this.s = new Array(w * h).fill(0);
  }

  set(x, y, col, edge, soft) {
    if (!col || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.c[i] = col;
    this.e[i] = edge || col;
    this.s[i] = soft ? 1 : 0;
  }

  rect(x, y, w, h, col, edge, soft) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) this.set(x + i, y + j, col, edge, soft);
    }
  }

  row(x, y, w, col, edge, soft) { this.rect(x, y, w, 1, col, edge, soft); }

  col(x, y, h, col, edge, soft) { this.rect(x, y, 1, h, col, edge, soft); }

  bands(y, list, edge, soft) {
    for (const [x0, x1, col] of list) this.row(x0, y, x1 - x0 + 1, col, edge, soft);
  }

  // 실루엣 바깥 1px 테두리 — 바깥에서 닿는 빈 칸만 채웁니다.
  outline() {
    const { w, h } = this;
    const src = this.c.slice(), edg = this.e.slice(), soft = this.s;
    const idx = (x, y) => x + y * w;
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !!src[idx(x, y)];
    const ext = new Uint8Array(w * h);
    const q = [];
    for (let x = 0; x < w; x++) { q.push([x, 0], [x, h - 1]); }
    for (let y = 0; y < h; y++) { q.push([0, y], [w - 1, y]); }
    while (q.length) {
      const [x, y] = q.pop();
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = idx(x, y);
      if (src[i] || ext[i]) continue;
      ext[i] = 1;
      q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(x, y);
        if (src[i] || !ext[i]) continue;
        let col = null;
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (!on(nx, ny)) continue;
          const j = idx(nx, ny);
          if (soft[j]) continue;
          col = edg[j];
          break;
        }
        if (col) { this.c[i] = col; this.e[i] = col; }
      }
    }
  }

  toCanvas() {
    const c = makeCanvas(this.w, this.h);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < this.h; y++) {
      let x = 0;
      while (x < this.w) {
        const col = this.c[x + y * this.w];
        if (!col) { x++; continue; }
        let n = 1;
        while (x + n < this.w && this.c[x + n + y * this.w] === col) n++;
        g.fillStyle = col;
        g.fillRect(x, y, n, 1);
        x += n;
      }
    }
    return c;
  }
}

// ── 머리 형태 — 레퍼런스 실측 비율 ──────────────────────
// short(유준): 정수리 12칸 → 외곽선 포함 14px · 얼굴은 아래로 갈수록 좁아지는 달걀형
// bob(지은):   정수리 12칸 + 옆머리 · 앞머리가 두 줄
const HEAD = {
  short: {
    hairX0: 3, hairX1: 12, hairBottom: 10,
    crown: [[1, 5, 10], [2, 4, 11], [3, 3, 12], [4, 3, 12]],
    faceRows: [[5, 6, 9], [6, 5, 10], [7, 5, 10], [8, 5, 10], [9, 6, 9], [10, 7, 8]],
    eyeX: [5, 9],
    taper: { 9: 1, 10: 2 },
    locks: [],
    bob: false,
  },
  bob: {
    hairX0: 2, hairX1: 13, hairBottom: 14,
    crown: [[1, 5, 10], [2, 4, 11], [3, 3, 12], [4, 2, 13], [5, 2, 13]],
    faceRows: [[6, 6, 9], [7, 5, 10], [8, 5, 10], [9, 5, 10], [10, 7, 8]],
    eyeX: [5, 9],
    taper: { 9: 1, 10: 2 },
    locks: [[11, 3, 4], [12, 3, 4], [13, 4, 4]],
    bob: true,
  },
};

function lookShape(L) {
  return HEAD[L.hairStyle] || HEAD.short;
}

// 4프레임 걷기 — 다리: 들기(lift)·벌리기(dx) · 팔: 앞뒤 스윙
const SWING = [0, -1, 1, 0];
const LEG_POSE = [
  [{ dx: 0, lift: 0 }, { dx: 0, lift: 0 }],
  [{ dx: -1, lift: 1 }, { dx: 1, lift: 0 }],
  [{ dx: 0, lift: 0 }, { dx: 0, lift: 0 }],
  [{ dx: 1, lift: 0 }, { dx: -1, lift: 1 }],
];

// ── 다리 (정면·후면) ───────────────────────────────────
function legsFrontBack(G, L, k, f) {
  const p = L.pants, sh = L.shoe;
  for (let i = 0; i < 2; i++) {
    const st = LEG_POSE[f][i];
    const x = LEG_X[i] + st.dx;
    const yEnd = LEG_END - st.lift;
    G.rect(x, LEG_TOP, 2, yEnd - LEG_TOP + 1, p[1], p[3], true);
    G.col(x, LEG_TOP, yEnd - LEG_TOP + 1, p[2], p[3], true);          // 바깥 그늘
    G.col(x + 1, LEG_TOP, yEnd - LEG_TOP + 1, p[0], p[3], true);      // 안쪽 결
    const fy = yEnd + 1;
    const sx = i === 0 ? x - 1 : x;
    G.rect(sx, fy, 3, 2, sh[1], sh[3], true);
    G.row(sx, fy, 3, sh[0], sh[3], true);                             // 신발 윗면
    G.row(sx, fy + 1, 3, L.sole, sh[3], true);                        // 밑창
  }
}

// ── 몸통 · 목 ──────────────────────────────────────────
function torsoFrontBack(G, L, k, f, Y, back) {
  const top = L.top, sk = L.skin;
  // 어깨 윗줄(y12) — 목은 가운데 두 칸만 보입니다
  G.row(5, Y(NECK), 6, top[1], top[3]);
  if (L.topKind === 'turtleneck') {
    G.row(5, Y(NECK), 6, top[2], top[3]);
    G.row(6, Y(NECK), 4, top[1], top[3]);
    G.row(7, Y(NECK), 2, top[0], top[3]);
  } else if (!back) {
    G.set(7, Y(NECK), sk[2], sk[3]);
    G.set(8, Y(NECK), sk[2], sk[3]);
  }
  // 몸통 — 어깨에서 한 칸씩 풀리며 둥글게, 밑단에서 한 칸 좁힘
  G.row(5, Y(SH), 6, top[0], top[3]);
  G.row(4, Y(SH), 1, top[1], top[3]);
  G.row(11, Y(SH), 1, top[1], top[3]);
  if (!back && L.topKind !== 'turtleneck') {
    G.row(5, Y(SH), 2, top[2], top[3]);                  // 깃 단
    G.row(9, Y(SH), 2, top[2], top[3]);
  }
  for (let y = SH + 1; y <= HEM - 1; y++) G.row(4, Y(y), 8, top[1], top[3]);
  G.row(4, Y(HEM), 8, top[2], top[3]);                   // 밑단 그늘
  G.row(6, Y(SH + 1), 3, top[0], top[3]);                // 가슴 위 결
  G.col(10, Y(SH + 1), HEM - SH - 2, top[2], top[3]);    // 오른쪽 그늘
  if (back) G.col(7, Y(SH + 1), HEM - SH - 2, top[2], top[3]);   // 등 가운데 그늘

  // 앞치마
  if (L.apron && !back) {
    const ap = L.apron;
    G.rect(5, Y(16), 6, 4, ap[1], ap[3]);
    G.row(5, Y(16), 6, ap[0], ap[3]);
    G.row(5, Y(HEM), 6, ap[2], ap[3]);
    G.set(6, Y(SH), ap[1], ap[3]);
    G.set(9, Y(SH), ap[1], ap[3]);
  }
}

// ── 팔 ─────────────────────────────────────────────────
function armsFrontBack(G, L, k, f, Y) {
  const top = L.top, sk = L.skin;
  const swing = SWING[f];
  const long = L.sleeve === 'long';
  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? 2 : 12;
    const sw = i === 0 ? swing : -swing;
    const y0 = Y(SH + 1) + (sw > 0 ? 1 : 0);
    const y1 = Y(HEM) + (sw < 0 ? -1 : 0);
    G.set(i === 0 ? 3 : 12, Y(SH), top[1], top[3]);       // 어깨 한 칸
    const cuff = long ? y1 - 1 : y0 + 3;                   // 소매 끝
    for (let y = y0; y <= y1; y++) {
      const sleeve = y <= cuff;
      const col = sleeve ? top[2] : (y === y1 ? sk[2] : sk[0]);
      const edge = sleeve ? top[3] : sk[3];
      G.row(x, y, 2, col, edge);
      G.set(i === 0 ? x : x + 1, y, sleeve ? (L.sleeveEdge || top[3]) : sk[2], edge);   // 바깥 테두리
    }
  }
}

// ── 눈 (정면) — 2×2, 흰자 + 눈동자, 입 픽셀 없음 ────────
function eyesFront(G, L, k, Y) {
  const W = L.eyeWhite || '#ffffff';
  const lid = L.eyeLid || L.eye;
  for (let i = 0; i < 2; i++) {
    const x = k.eyeX[i];
    const inner = i === 0 ? x + 1 : x;
    const outer = i === 0 ? x : x + 1;
    G.set(outer, Y(EYE_Y), W, L.eye);              // 흰자 — 바깥 위 한 칸
    G.set(inner, Y(EYE_Y), L.iris, L.eye);
    G.set(outer, Y(EYE_Y + 1), L.iris, L.eye);
    G.set(inner, Y(EYE_Y + 1), L.irisDark, L.eye);
  }
}

// ── 얼굴 (정면) — 아래로 좁아지는 달걀형 ────────────────
function faceFront(G, L, k, Y) {
  const sk = L.skin;
  for (const [y, a, b] of k.faceRows) G.row(a, Y(y), b - a + 1, sk[0], sk[3]);
  const top = k.faceRows[0];
  G.row(top[1], Y(top[0]), top[2] - top[1] + 1, sk[1], sk[3]);   // 앞머리 그늘
  G.set(8, Y(9), sk[1], sk[3]);                          // 코 — 한 칸
  if (L.blush) {
    G.set(k.faceRows[2][1], Y(10), L.blush, sk[3]);
    G.set(k.faceRows[2][2], Y(10), L.blush, sk[3]);
  }
  const last = k.faceRows[k.faceRows.length - 1];
  G.row(last[1], Y(last[0]), last[2] - last[1] + 1, sk[1], sk[3]);   // 턱 그늘
  eyesFront(G, L, k, Y);
}

function faceBack(G, L, k, Y) {
  G.row(7, Y(NECK), 2, L.skin[1], L.skin[3]);            // 목덜미
}

// ── 머리카락 — 얼굴 둘레를 정확히 감싸도록 채웁니다 ──────
function hairFront(G, L, k, Y) {
  const hr = L.hair, e = hr[3];
  const [light, base, shade] = hr;
  const hi = L.hairShine || light;
  const faceAt = new Map(k.faceRows.map((r) => [r[0], [r[1], r[2]]]));
  for (const [y, a, b] of k.crown) G.row(a, Y(y), b - a + 1, base, e);
  const lastFace = k.faceRows[k.faceRows.length - 1][0];
  for (let y = k.crown[k.crown.length - 1][0] + 1; y <= k.hairBottom; y++) {
    const f = faceAt.get(y);
    const t = k.taper[y] || 0;
    if (f) {
      if (f[0] - 1 >= k.hairX0 + t) G.row(k.hairX0 + t, Y(y), f[0] - k.hairX0 - t, base, e);
      if (k.hairX1 - t >= f[1] + 1) G.row(f[1] + 1, Y(y), k.hairX1 - t - f[1], base, e);
    } else if (y > lastFace) {
      for (const [ly, lx0, lx1] of k.locks) {
        if (ly !== y) continue;
        G.row(lx0, Y(y), lx1 - lx0 + 1, base, e);
        G.row(k.hairX0 + k.hairX1 - lx1, Y(y), lx1 - lx0 + 1, base, e);
      }
    }
  }
  // 톤 — 왼쪽 밝은 결 + 반짝임, 오른쪽 그늘
  G.row(k.hairX0 + 1, Y(3), 3, light, e);
  G.row(k.hairX0 + 1, Y(4), 3, light, e);
  G.set(k.hairX0 + 2, Y(2), hi, e);
  G.set(k.hairX0 + 3, Y(2), hi, e);
  G.set(k.hairX0 + 2, Y(3), hi, e);
  G.col(k.hairX1, Y(4), 3, shade, e);
  G.col(k.hairX1 - 1, Y(5), 2, shade, e);
  for (let y = 9; y <= k.hairBottom; y++) {
    const f = faceAt.get(y);
    const t = k.taper[y] || 0;
    if (f) {
      G.set(k.hairX0 + t, Y(y), shade, e);
      G.set(k.hairX1 - t, Y(y), shade, e);
    }
  }
  if (k.bob) {
    G.set(9, Y(6), base, e);
    G.set(6, Y(6), base, e);
    G.col(k.hairX1 - 1, Y(10), 2, shade, e);
    for (const [ly, lx0, lx1] of k.locks) {
      G.row(lx0, Y(ly), lx1 - lx0 + 1, ly > 12 ? shade : base, e);
      G.row(k.hairX0 + k.hairX1 - lx1, Y(ly), lx1 - lx0 + 1, shade, e);
    }
  } else {
    G.set(9, Y(6), base, e);      // 앞머리 끝
    G.set(6, Y(6), shade, e);
  }
}

function hairBack(G, L, k, Y) {
  const hr = L.hair, e = hr[3];
  const [light, base, shade] = hr;
  const hi = L.hairShine || light;
  for (const [y, a, b] of k.crown) G.row(a, Y(y), b - a + 1, base, e);
  for (let y = k.crown[k.crown.length - 1][0] + 1; y <= k.hairBottom; y++) {
    const t = y >= 12 && k.bob ? y - 11 : 0;
    G.row(k.hairX0 + t, Y(y), k.hairX1 - k.hairX0 + 1 - t * 2, base, e);
  }
  G.row(k.hairX0 + 1, Y(3), 3, light, e);
  G.row(k.hairX0 + 1, Y(4), 3, light, e);
  G.set(k.hairX0 + 2, Y(2), hi, e);
  G.col(7, Y(5), 5, shade, e);                            // 가르마
  G.row(k.hairX0 + 1, Y(10), k.hairX1 - k.hairX0 - 1, shade, e);
  G.row(k.hairX0 + 2, Y(11), k.hairX1 - k.hairX0 - 3, shade, e);
}

// ── 옆모습 (왼쪽을 봄 · 오른쪽은 좌우 반전) ─────────────
// 머리 폭 9칸(x4~x12) · 얼굴 x4~x7 · 몸통 6칸(x6~x11) — 정면과 같은 비율입니다.
function drawSide(G, L, k, f) {
  const bob = f === 1 || f === 3 ? -1 : 0;
  const Y = (y) => y + bob;
  const sk = L.skin, hr = L.hair, e = hr[3];
  const [light, base, shade] = hr;
  const hi = L.hairShine || light;
  const p = L.pants, sh = L.shoe, top = L.top;
  const long = L.sleeve === 'long';
  const wide = k.bob;

  // ── 다리 — 뒤(먼 쪽)부터, 앞뒤로 교차 ──
  const pose = [
    { near: 0, far: 0, nearLift: 0, farLift: 0 },
    { near: -2, far: 1, nearLift: 0, farLift: 1 },
    { near: 0, far: 0, nearLift: 0, farLift: 0 },
    { near: 2, far: -1, nearLift: 1, farLift: 0 },
  ][f];
  const legSide = (hipX, dx, lift, far) => {
    const x = hipX + dx;
    const yEnd = LEG_END - lift;
    G.rect(x, LEG_TOP, 2, yEnd - LEG_TOP + 1, far ? p[2] : p[1], p[3], true);
    G.col(x, LEG_TOP, yEnd - LEG_TOP + 1, far ? p[3] : p[2], p[3], true);
    const fy = yEnd + 1;
    G.rect(x - 2, fy, 4, 2, far ? sh[2] : sh[1], sh[3], true);       // 발끝이 앞으로
    G.row(x - 2, fy, 4, far ? sh[1] : sh[0], sh[3], true);
    G.row(x - 2, fy + 1, 4, L.sole, sh[3], true);
  };
  legSide(9, pose.far, pose.farLift, true);
  legSide(7, pose.near, pose.nearLift, false);

  // ── 몸통 ──
  const tx0 = 6, tx1 = 12;
  if (L.topKind === 'turtleneck') {
    G.row(tx0, Y(NECK), 6, top[2], top[3]);
    G.row(tx0 + 1, Y(NECK), 3, top[1], top[3]);
  } else {
    G.row(tx0 + 1, Y(NECK), 2, sk[2], sk[3]);
  }
  for (let y = SH; y <= HEM; y++) G.row(tx0, Y(y), tx1 - tx0 + 1, top[1], top[3]);
  G.row(tx0 + 1, Y(SH), tx1 - tx0 - 1, top[0], top[3]);
  G.col(tx1, Y(SH + 1), HEM - SH - 1, top[2], top[3]);     // 등쪽 그늘
  G.row(tx0, Y(HEM), tx1 - tx0 + 1, top[2], top[3]);
  if (L.apron) {
    const ap = L.apron;
    G.rect(tx0, Y(16), 4, 4, ap[1], ap[3]);
    G.row(tx0, Y(16), 5, ap[0], ap[3]);
    G.row(tx0, Y(HEM), 4, ap[2], ap[3]);
  }

  // ── 가까운 팔 ──
  const ax = tx0 + SWING[f];
  const ay = Y(SH + 1);
  const aEnd = Y(HEM);
  const cuff = long ? aEnd - 1 : ay + 3;
  for (let y = ay; y <= aEnd; y++) {
    const sleeve = y <= cuff;
    const col = sleeve ? top[2] : (y === aEnd ? sk[2] : sk[0]);
    G.row(ax, y, 2, col, sleeve ? top[3] : sk[3]);
    G.set(ax, y, sleeve ? (L.sleeveEdge || top[3]) : sk[2], sleeve ? top[3] : sk[3]);
  }

  // ── 얼굴 (왼쪽을 향함) ──
  const rows = [[6, 4, 8], [7, 3, 8], [8, 3, 8], [9, 3, 8], [10, 4, 8]];
  for (const [y, a, b] of rows) G.row(a, Y(y), b - a + 1, sk[0], sk[3]);
  G.row(5, Y(11), 4, sk[1], sk[3]);                        // 턱
  G.col(8, Y(6), 5, sk[1], sk[3]);                         // 볼 그늘
  G.set(3, Y(9), sk[1], sk[3]);                            // 코

  // 눈 — 한 칸
  G.set(4, Y(EYE_Y), L.eyeWhite || '#ffffff', L.eye);
  G.set(4, Y(EYE_Y + 1), L.iris, L.eye);

  // ── 머리카락 ──
  G.bands(Y(1), [[7, 11, base]], e);
  G.bands(Y(2), [[5, 12, base]], e);
  G.bands(Y(3), [[4, 12, base]], e);
  G.bands(Y(4), [[4, 5, light], [6, 12, base]], e);
  G.bands(Y(5), [[4, 5, light], [6, 12, base]], e);
  G.set(5, Y(2), hi, e);
  G.set(6, Y(2), hi, e);
  G.col(11, Y(4), 4, shade, e);
  if (wide) {
    for (let y = 6; y <= 11; y++) G.row(9, Y(y), 5, base, e);        // 뒤통수
    G.row(9, Y(11), 5, shade, e);
    G.bands(Y(12), [[6, 12, base]], e);
    G.bands(Y(13), [[7, 12, shade]], e);
    G.bands(Y(14), [[8, 11, shade]], e);
    G.set(4, Y(6), base, e);                                         // 앞머리 한 칸
  } else {
    for (let y = 6; y <= 10; y++) G.row(9, Y(y), 4, base, e);
    G.bands(Y(11), [[9, 12, shade]], e);
    G.set(4, Y(6), base, e);
  }

  if (L.hat) hat(G, L, Y(0));
}

function hat(G, L, y0) {
  const h = L.hat;
  G.row(4, y0 + 1, 8, h[1], h[3]);       // 왕관
  G.row(3, y0 + 2, 10, h[1], h[3]);
  G.row(3, y0 + 3, 10, h[2], h[3]);
  G.row(4, y0 + 1, 4, h[0], h[3]);       // 왕관 하이라이트
  G.row(2, y0 + 4, 12, h[2], h[3]);      // 챙
  G.row(1, y0 + 5, 14, h[0], h[3]);      // 챙 끝
}

// ── 조립 ───────────────────────────────────────────────
function drawCharFrame(g, look, dir, f) {
  const L = look;
  const k = lookShape(L);
  const S = new Sheet();
  const bob = f === 1 || f === 3 ? -1 : 0;
  const Y = (y) => y + bob;

  if (dir === 'left') {
    drawSide(S, L, k, f);
  } else {
    const back = dir === 'up';
    legsFrontBack(S, L, k, f);
    torsoFrontBack(S, L, k, f, Y, back);
    armsFrontBack(S, L, k, f, Y);
    if (back) {
      faceBack(S, L, k, Y);
      hairBack(S, L, k, Y);
    } else {
      faceFront(S, L, k, Y);
      hairFront(S, L, k, Y);
    }
    if (L.hat) hat(S, L, Y(0));
  }

  S.outline();
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, CW, CH);
  g.drawImage(S.toCanvas(), 0, 0);
}

function mirrorCanvas(src) {
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.translate(src.width, 0);
  g.scale(-1, 1);
  g.drawImage(src, 0, 0);
  return c;
}

function makeChar(look) {
  const out = {};
  for (const dir of ['down', 'up', 'left']) {
    out[dir] = [];
    for (let f = 0; f < 4; f++) {
      const c = makeCanvas(CW, CH);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      drawCharFrame(g, look, dir, f);
      out[dir].push(c);
    }
  }
  // 오른쪽 = 왼쪽의 정확한 좌우 반전 (방향이 어긋날 수 없도록)
  out.right = out.left.map(mirrorCanvas);
  return out;
}

export const LOOKS = {
  // 유준 — 검은 머리 · 흰 피부 · 검은 반팔티/슬랙스/검정 운동화
  yujun: {
    hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#fde6cf', '#f3cdaf', '#dcab88', '#a3765a'],
    hair: ['#3c3952', '#221f2c', '#13101a', '#08060c'],
    hairShine: '#7d7898',
    top: ['#66667e', '#4e4e60', '#333340', '#171720'],
    pants: ['#49525f', '#3a414d', '#242a33', '#0e1116'],
    shoe: ['#3a3a46', '#26262f', '#17171d', '#0a0a0e'],
    sole: '#868c9a',
    eye: '#241a22', eyeLid: '#1b1320', eyeWhite: '#ffffff', iris: '#6e6788', irisDark: '#2f2a44',
  },
  // 지은 — 갈색 중단발 · 흰 피부 · 아이보리 목폴라/베이지 바지/베이지 슬리퍼
  jieun: {
    hairStyle: 'bob', sleeve: 'long', topKind: 'turtleneck', foot: 'slipper',
    skin: ['#fde7d4', '#f4cfb2', '#e0b391', '#a97a5b'],
    hair: ['#cf9a5f', '#9a653c', '#613d22', '#30190b'],
    hairShine: '#eec089',
    top: ['#fffdf6', '#f4ecd8', '#d3c2a2', '#6b5a44'],
    sleeveEdge: '#8d7a5e',
    pants: ['#dcbb8b', '#c9a97a', '#a98a5e', '#6f5436'],
    shoe: ['#b98f60', '#9c7549', '#7a5a34', '#4e3820'],
    sole: '#8a6a44',
    eye: '#3a2430', eyeWhite: '#ffffff', iris: '#9a5f34', irisDark: '#4e2e18', blush: '#f7bcae',
  },
  // 마을 주민
  dal: {
    hairStyle: 'bob', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f8d9bb', '#e8b995', '#cf9a74', '#9c6c48'],
    hair: ['#d18b53', '#a4602f', '#713c19', '#381c08'],
    hairShine: '#f0b57c',
    top: ['#f6b492', '#e28c69', '#bb6a4b', '#6f3826'],
    pants: ['#8b7a9c', '#6a5b7c', '#4e4260', '#251d33'],
    shoe: ['#a08060', '#7a5c3e', '#5b432c', '#321f11'],
    sole: '#6a4f36',
    eye: '#2c2128', eyeLid: '#20140c', eyeWhite: '#ffffff', iris: '#c39458', irisDark: '#5a4020',
    apron: ['#fdf5e4', '#f0e2c4', '#d8c6a2', '#9c8862'],
  },
  momo: {
    hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f6d2ae', '#e2ab81', '#c99065', '#90603c'],
    hair: ['#7b8094', '#454956', '#2b2e38', '#12141a'],
    hairShine: '#a2a8ba',
    top: ['#a8cbf0', '#789fd0', '#5074a2', '#2b405c'],
    pants: ['#66788a', '#47565f', '#313d47', '#141b21'],
    shoe: ['#6a6660', '#464340', '#2f2d29', '#131211'],
    sole: '#8a857c',
    eye: '#241c20', eyeLid: '#141b2b', eyeWhite: '#ffffff', iris: '#7fa2cc', irisDark: '#2d4364',
    hat: ['#f7e0a8', '#ddb56e', '#b78d4a', '#73552a'],
  },
  bori: {
    hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f4cfa8', '#dcaa80', '#bd895e', '#8a5c36'],
    hair: ['#a37f57', '#6a482c', '#472e1a', '#22140a'],
    hairShine: '#cba06a',
    top: ['#c2da94', '#93b167', '#6b8747', '#3a4c22'],
    pants: ['#94795a', '#6b5238', '#4b3320', '#22160d'],
    shoe: ['#7a5c40', '#4f3a28', '#382818', '#1a1108'],
    sole: '#6b5136',
    eye: '#241c20', eyeLid: '#1c1208', eyeWhite: '#ffffff', iris: '#b8924e', irisDark: '#4e3a1c',
    apron: ['#f2ead4', '#ded2b0', '#c2b48c', '#8a7d5a'],
  },
};

// v19 — 콩이 코드 판(걷기 시트가 들어오기 전 임시). 새로 그리지 않고 기존 주민 판(bori 모양)에 색만 바꿔 씁니다.
LOOKS.kong = {
  ...LOOKS.bori,
  hair: ['#b07a48', '#8a5a32', '#5e3b1e', '#2e1c0c'],
  hairShine: '#d29c66',
  top: ['#e0a868', '#c98a4a', '#9c6632', '#5a3818'],
  pants: ['#7a644a', '#5a4632', '#3e3020', '#1e160c'],
  hat: ['#6a8cb8', '#3f5f8a', '#2c4466', '#162236'],
};

export function buildCodeChar(key) {
  const lookKey = key === 'boy' ? 'yujun' : key === 'girl' ? 'jieun' : key;
  const raw = makeChar(LOOKS[lookKey] || LOOKS.yujun);
  // 16×30 코드 판을 48×56 셀 가운데·바닥에 앉혀 시트 판과 같은 좌표계로 맞춥니다.
  const out = {};
  const ox = Math.round((CHAR_W - CODE_CHAR_W) / 2);
  const oy = CHAR_H - CODE_CHAR_H;
  for (const dir of ['down', 'up', 'left', 'right']) {
    out[dir] = raw[dir].map((src) => {
      const c = makeCanvas(CHAR_W, CHAR_H);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(src, ox, oy);
      return c;
    });
  }
  return out;
}

// ── v19 초상화 (제안서 5절) ───────────────────────────
// 시트 규격: public/assets/portraits/{id}.png · 256×64 RGBA · 64×64 칸 4개, 왼쪽부터 기본·웃음·곤란·놀람.
// 그림은 사람이 만들어 넣습니다(코드로 그리지 않음). 목록(v19-assets.json)에 없거나 규격이 다르면 그 주민은
// 초상화 없이 지금 대화창 그대로 나옵니다.
export const PORTRAIT_FILES = { dal: 'dal', momo: 'momo', bori: 'bori', kong: 'kong' };
export const PORTRAIT_SIZE = 64;
export const PORTRAIT_FACES = ['base', 'smile', 'worry', 'surprise'];

export async function buildPortraits() {
  const out = {};
  const opt = await loadOptionalAssets();
  await Promise.all(Object.entries(PORTRAIT_FILES).map(async ([id, file]) => {
    if (!opt.portraits.includes(file)) return;
    try {
      const img = await loadImage(`/assets/portraits/${file}.png?v=19`);
      if (img.width !== PORTRAIT_SIZE * PORTRAIT_FACES.length || img.height !== PORTRAIT_SIZE) {
        console.warn('[portraits] 규격이 달라 건너뜀(256×64 필요):', file, img.width, img.height);
        return;
      }
      const faces = {};
      PORTRAIT_FACES.forEach((face, i) => {
        const c = makeCanvas(PORTRAIT_SIZE, PORTRAIT_SIZE);
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(img, i * PORTRAIT_SIZE, 0, PORTRAIT_SIZE, PORTRAIT_SIZE, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);
        faces[face] = c;
      });
      out[id] = faces;
    } catch (err) {
      console.warn('[portraits] 로드 실패, 초상화 없이 진행:', file, err.message);
    }
  }));
  return out;
}

// v19 — 이야기 완료 장식(우편함 · 새 난간 · 풍년 깃발). 목록에 있을 때만 불러오고, 없으면 기존 그림으로 대신합니다.
export const STORY_OBJ_FILES = { mailbox: 'objs/mailbox.png', railNew: 'objs/post_new.png', flag: 'objs/flag.png' };
export async function buildStoryObjects() {
  const out = {};
  const opt = await loadOptionalAssets();
  await Promise.all(Object.entries(STORY_OBJ_FILES).map(async ([key, rel]) => {
    const name = rel.replace(/^objs\//, '').replace(/\.png$/, '');
    if (!opt.objs.includes(name)) return;
    const img = await loadWorldImage(rel);
    if (img) out[key] = img;
  }));
  return out;
}

export function buildCharsFromCode() {
  const out = {};
  for (const key of Object.keys(CHAR_FILES)) out[key] = buildCodeChar(key);
  return out;
}

// ── 도구 · 아이템 아이콘 ────────────────────────────────
function buildIconsCode() {
  const out = {};
  const mk = (fn) => {
    const c = makeCanvas(16, 16);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    fn(g);
    return c;
  };
  out.hoe = mk((g) => {
    px(g, 3, 10, 2, 2, '#8a5f37');
    px(g, 4, 8, 2, 2, '#8a5f37');
    px(g, 5, 6, 2, 2, '#8a5f37');
    px(g, 6, 4, 2, 2, '#8a5f37');
    px(g, 8, 2, 4, 2, '#c9c9d2');
    px(g, 9, 1, 4, 2, '#e0e0e8');
    px(g, 8, 4, 2, 2, '#9a9aa6');
  });
  out.water = mk((g) => {
    px(g, 3, 6, 8, 7, '#5f86b8');
    px(g, 4, 7, 6, 4, '#7fa8d9');
    px(g, 10, 4, 4, 2, '#5f86b8');
    px(g, 12, 2, 2, 3, '#5f86b8');
    px(g, 4, 4, 4, 2, '#8a6b4a');
    px(g, 11, 6, 3, 1, '#9cc4d8');
  });
  out.axe = mk((g) => {
    px(g, 4, 11, 2, 2, '#8a5f37');
    px(g, 5, 9, 2, 2, '#8a5f37');
    px(g, 6, 7, 2, 2, '#8a5f37');
    px(g, 7, 5, 2, 2, '#8a5f37');
    px(g, 8, 3, 2, 3, '#8a5f37');
    px(g, 9, 2, 5, 4, '#c9c9d2');
    px(g, 10, 1, 4, 2, '#e0e0e8');
    px(g, 9, 5, 4, 1, '#9a9aa6');
  });
  out.pickaxe = mk((g) => {
    px(g, 3, 12, 2, 2, '#8a5f37');
    px(g, 4, 10, 2, 2, '#8a5f37');
    px(g, 5, 8, 2, 2, '#8a5f37');
    px(g, 6, 6, 2, 2, '#8a5f37');
    px(g, 7, 4, 2, 2, '#8a5f37');
    px(g, 8, 2, 2, 3, '#8a5f37');
    px(g, 4, 2, 10, 2, '#c9c9d2');
    px(g, 3, 3, 3, 2, '#9a9aa6');
    px(g, 12, 3, 3, 2, '#9a9aa6');
  });
  out.scythe = mk((g) => {
    px(g, 4, 12, 2, 2, '#8a5f37');
    px(g, 4, 10, 2, 2, '#8a5f37');
    px(g, 5, 8, 2, 2, '#8a5f37');
    px(g, 5, 6, 2, 2, '#8a5f37');
    px(g, 6, 4, 2, 2, '#8a5f37');
    px(g, 8, 3, 2, 2, '#c9c9d2');
    px(g, 10, 4, 3, 2, '#c9c9d2');
    px(g, 12, 5, 2, 2, '#e0e0e8');
    px(g, 8, 5, 4, 1, '#9a9aa6');
  });
  out.seeds = mk((g) => {
    px(g, 4, 5, 8, 9, '#c79a5c');
    px(g, 4, 4, 8, 2, '#a3764a');
    px(g, 5, 6, 6, 2, '#e0c28a');
    px(g, 6, 8, 2, 2, '#5f8a3a');
    px(g, 9, 9, 2, 2, '#5f8a3a');
    px(g, 6, 11, 2, 2, '#8a5f37');
    px(g, 9, 11, 2, 2, '#5f8a3a');
  });
  out.hand = mk((g) => {
    px(g, 5, 4, 6, 8, SKIN);
    px(g, 4, 6, 2, 4, SKIN);
    px(g, 5, 2, 2, 3, SKIN);
    px(g, 8, 2, 2, 3, SKIN);
    px(g, 5, 11, 6, 2, '#dfa97e');
  });
  out.wood = mk((g) => {
    px(g, 2, 8, 12, 3, '#8a5f37');
    px(g, 3, 7, 10, 1, '#a3764a');
    px(g, 5, 5, 2, 3, '#8a5f37');
    px(g, 10, 4, 2, 4, '#7a5230');
  });
  out.stone = mk((g) => {
    px(g, 3, 6, 10, 7, '#8d8d96');
    px(g, 4, 5, 8, 2, '#a5a5ae');
    px(g, 5, 7, 4, 3, '#babac2');
    px(g, 3, 12, 10, 1, '#6b6b74');
  });
  out.fiber = mk((g) => {
    px(g, 4, 3, 2, 9, '#5f8a3a');
    px(g, 7, 2, 2, 10, '#4f8f3a');
    px(g, 10, 4, 2, 8, '#5f8a3a');
    px(g, 5, 11, 7, 2, '#8a5f37');
  });
  out.bread = mk((g) => {
    px(g, 2, 6, 12, 7, '#c98f4a');
    px(g, 3, 5, 10, 3, '#e0b06a');
    px(g, 4, 7, 3, 2, '#f0d09a');
    px(g, 9, 8, 3, 2, '#f0d09a');
    px(g, 2, 12, 12, 1, '#a3764a');
  });
  out.coffee = mk((g) => {
    px(g, 4, 4, 8, 9, '#f2e9d8');
    px(g, 4, 4, 8, 2, '#c9795a');
    px(g, 11, 6, 2, 4, '#f2e9d8');
    px(g, 5, 2, 2, 2, '#b08d5e');
    px(g, 6, 6, 4, 3, '#6b4526');
  });
  for (const [id, c] of Object.entries({
    turnip: ['#f2e7d6', '#4f9a3d'], potato: ['#c79a5c', '#3f8a36'],
    strawberry: ['#d94b46', '#3f8a36'], corn: ['#e8c24a', '#4f9a3d'],
  })) {
    out[id] = mk((g) => {
      px(g, 4, 6, 8, 8, c[0]);
      px(g, 5, 7, 6, 5, '#ffffff44');
      px(g, 3, 3, 3, 4, c[1]);
      px(g, 7, 2, 3, 4, c[1]);
      px(g, 10, 3, 3, 4, c[1]);
      px(g, 4, 13, 8, 1, '#00000022');
      if (id === 'strawberry') {
        px(g, 6, 8, 1, 1, '#ffe0a0'); px(g, 9, 9, 1, 1, '#ffe0a0'); px(g, 7, 11, 1, 1, '#ffe0a0');
      }
      if (id === 'corn') {
        for (let y = 7; y < 13; y += 2) px(g, 5, y, 6, 1, '#c9a03a');
      }
    });
  }
  return out;
}

function buildCropsCode(crops) {
  const out = {};
  for (const [id, meta] of Object.entries(crops)) {
    out[id] = [0, 1, 2, 3].map((s) => drawCropSprite(meta, s, id));
  }
  return out;
}
