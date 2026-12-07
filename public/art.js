// 포근한 마을 v6 — 도트 그래픽 생성기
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

export function buildTiles() {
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

function drawTree(g, blossom) {
  const trunk = '#7a5230';
  px(g, 13, 26, 7, 17, trunk);
  px(g, 13, 26, 3, 17, '#8a6038');
  px(g, 16, 26, 4, 17, '#6b4526');
  px(g, 12, 40, 9, 3, '#5e3f24');
  px(g, 9, 42, 15, 2, '#5e3f24');
  const leaf = blossom ? ['#c98da1', '#e3a3b6', '#f0bccb', '#f7d3dd'] : ['#356e2a', '#3f7f32', '#4f9a3d', '#63ad4a'];
  for (const [x, y, r] of [[16, 15, 11], [7, 19, 8], [25, 19, 8], [13, 7, 8], [23, 25, 7], [8, 27, 6]]) {
    blob(g, x, y, r, leaf[0]);
  }
  for (const [x, y, r] of [[16, 14, 9], [7, 18, 6], [24, 18, 6], [13, 7, 6], [22, 24, 5]]) {
    blob(g, x, y, r, leaf[1]);
  }
  for (const [x, y, r] of [[13, 11, 5], [6, 16, 3], [21, 14, 4], [22, 21, 3], [10, 23, 3]]) {
    blob(g, x, y, r, leaf[2]);
  }
  px(g, 11, 6, 4, 2, leaf[3]);
  px(g, 8, 13, 3, 2, leaf[3]);
  px(g, 21, 12, 3, 2, leaf[3]);
  px(g, 15, 20, 2, 2, leaf[3]);
  px(g, 3, 33, 1, 1, leaf[1]);
  px(g, 27, 30, 1, 1, leaf[1]);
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
  // 지붕
  const roofH = Math.round(hpx * 0.55);
  for (let y = 6; y < roofH; y++) {
    const t = (y - 6) / (roofH - 6);
    const half = Math.round((wpx * 0.28) + t * (wpx * 0.21));
    const x0 = Math.round(wpx / 2 - half);
    const x1 = Math.round(wpx / 2 + half);
    px(g, x0, y, x1 - x0, 1, colors.roof);
    if (y % 5 === 0) px(g, x0, y, x1 - x0, 1, colors.roofDark);
  }
  // 지붕 테두리
  px(g, 2, roofH - 3, wpx - 4, 3, colors.roofDark);
  px(g, 2, roofH - 4, wpx - 4, 1, colors.roofLight);
  // 굴뚝
  px(g, 12, 0, 8, 10, '#9a6b5c');
  px(g, 11, 0, 10, 2, '#7a4f42');
  px(g, 14, 4, 4, 4, '#5e3f24');
  // 벽
  const wallY = roofH;
  const wallH = hpx - wallY - 2;
  px(g, 3, wallY, wpx - 6, wallH, colors.wall);
  px(g, 3, wallY, wpx - 6, 3, colors.wallDark);
  for (let x = 6; x < wpx - 6; x += 12) px(g, x, wallY + 3, 1, wallH, colors.wallDark);
  // 창문
  const win = (wx) => {
    px(g, wx, wallY + 8, 14, 12, '#4a6b8a');
    px(g, wx + 1, wallY + 9, 12, 10, '#9cc4d8');
    px(g, wx + 6, wallY + 9, 2, 10, '#4a6b8a');
    px(g, wx + 1, wallY + 13, 12, 2, '#4a6b8a');
    px(g, wx + 2, wallY + 10, 4, 2, '#d8ecf4');
  };
  win(8);
  win(wpx - 24);
  // 문
  const dx = Math.round((doorX + 0.5) * 16 - 8);
  const dy = hpx - Math.round(hpx * 0.32);
  px(g, dx - 1, dy - 1, 19, hpx - dy + 1, colors.wallDark);
  px(g, dx, dy, 17, hpx - dy, shop ? '#7a5230' : '#8a5f37');
  px(g, dx + 1, dy + 2, 15, hpx - dy - 2, shop ? '#9a6b3f' : '#a3764a');
  px(g, dx + 2, dy + 3, 6, 8, shop ? '#b98f61' : '#c8a06a');
  px(g, dx + 10, dy + 3, 5, 8, shop ? '#b98f61' : '#c8a06a');
  px(g, dx + 12, dy + 12, 2, 2, '#e8c24a');
  // 계단
  px(g, dx - 2, hpx - 3, 21, 3, '#a5a294');
  if (shop) {
    // 차양
    const ay = wallY + 3;
    for (let x = 3; x < wpx - 3; x += 8) {
      px(g, x, ay, 8, 6, (x / 8) % 2 ? '#e8e2d0' : '#c9574a');
    }
    px(g, 3, ay + 6, wpx - 6, 2, '#8a3f36');
    // 간판
    px(g, wpx / 2 - 20, ay + 10, 40, 13, '#8a5f37');
    px(g, wpx / 2 - 18, ay + 12, 36, 9, '#e8d5b0');
    px(g, wpx / 2 - 12, ay + 14, 6, 5, '#4f9a3d');
    px(g, wpx / 2 - 4, ay + 14, 8, 5, '#c79a5c');
    px(g, wpx / 2 + 6, ay + 14, 6, 5, '#d94b46');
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

export function buildObjects() {
  const tree = makeCanvas(32, 44);
  drawTree(tree.getContext('2d'), false);
  const blossom = makeCanvas(32, 44);
  drawTree(blossom.getContext('2d'), true);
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

  const houseRed = makeCanvas(96, 80);
  drawHouse(houseRed.getContext('2d'), {
    roof: '#b0463c', roofDark: '#8a352d', roofLight: '#c9574a',
    wall: '#e8d5b0', wallDark: '#b08d5e',
  }, 96, 80, 2, false);
  const houseBlue = makeCanvas(96, 80);
  drawHouse(houseBlue.getContext('2d'), {
    roof: '#4a6fa8', roofDark: '#36527f', roofLight: '#5f86b8',
    wall: '#e8d5b0', wallDark: '#b08d5e',
  }, 96, 80, 2, false);
  const shop = makeCanvas(96, 80);
  drawHouse(shop.getContext('2d'), {
    roof: '#7d6f9a', roofDark: '#5f5478', roofLight: '#9a8cb5',
    wall: '#e0c9a0', wallDark: '#a8895e',
  }, 96, 80, 2, true);
  const npcHouse = makeCanvas(80, 80);
  drawNpcHouse(npcHouse.getContext('2d'), 80, 80, 2);

  return {
    tree, blossom, rock, weed, branch, stump, bin, bed, lamp, bench, pot, sign, post, scarecrow, hay, fountain, stall,
    houseRed, houseBlue, shop, npcHouse,
  };
}

// ── 캐릭터 ─────────────────────────────────────────────
const SKIN = '#f2c9a0';
const SKIN_SHADE = '#dfa97e';

function shadeColor(hex, amt) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// 캐릭터 한 프레임 — 체형 · 머리 · 옷을 파라미터로 그립니다.
function drawCharFrame(g, look, dir, f) {
  const wide = look.build === 'broad';
  const skin = look.skin || SKIN;
  const skinShade = look.skinShade || shadeColor(skin, -22);
  const top = look.topColor || look.shirt || '#4a74b8';
  const topShade = look.topShade || shadeColor(top, -22);
  const topLight = shadeColor(top, 22);
  const pants = look.pants || '#3a4a6a';
  const pantsLight = shadeColor(pants, 16);
  const shoe = look.shoe || '#4a3626';
  const sole = look.sole || shadeColor(shoe, 46);
  const lips = look.lips || '#c98f74';
  const hair = look.hair || '#3a2a22';
  const hairL = look.hairLight || shadeColor(hair, 26);
  const style = look.style || 'short';
  const turtleneck = look.top === 'turtleneck';

  const bodyX = wide ? 3 : 4;
  const bodyW = wide ? 10 : 8;
  const armX = wide ? [1, 13] : [2, 12];
  const legX = wide ? [3, 8] : [4, 9];
  const legW = wide ? 4 : 3;
  const step = [0, 1, -1, 0][f];
  const armL = f === 1 ? 1 : f === 2 ? -1 : 0;
  const armR = -armL;

  // 그림자
  px(g, wide ? 3 : 4, 22, wide ? 10 : 8, 1, 'rgba(0,0,0,0.2)');

  // 다리
  // 다리 (사이를 비워 두 다리가 또렷하게)
  const leftUp = step > 0 ? 2 : f === 3 ? 1 : 0;
  const rightUp = step < 0 ? 2 : f === 3 ? 1 : 0;
  const lx = legX[0] - (step > 0 ? 1 : 0);
  const rx = legX[1] + (step < 0 ? 1 : 0);
  g.clearRect(legX[0] + legW, 17, legX[1] - legX[0] - legW, 6);
  px(g, lx, 17, legW, 5 - leftUp, pants);
  px(g, rx, 17, legW, 5 - rightUp, pants);
  px(g, lx, 17, 1, 4 - leftUp, pantsLight);
  px(g, rx, 17, 1, 4 - rightUp, pantsLight);
  px(g, lx + legW - 1, 17, 1, 4 - leftUp, shadeColor(pants, -26));
  px(g, rx + legW - 1, 17, 1, 4 - rightUp, shadeColor(pants, -26));
  px(g, lx, 21 - leftUp, legW, 2, shoe);
  px(g, rx, 21 - rightUp, legW, 2, shoe);
  px(g, lx, 22 - leftUp, legW, 1, sole);
  px(g, rx, 22 - rightUp, legW, 1, sole);

  // 몸통 (걷는 동안 위아래로 살짝 흔들립니다)
  g.save();
  const bob = f === 3 ? -1 : 0;
  g.translate(0, bob);
  px(g, bodyX, 10, bodyW, 7, top);
  px(g, bodyX, 10, bodyW, 1, topLight);
  px(g, bodyX + 2, 12, bodyW - 4, 1, shadeColor(top, 12));
  px(g, bodyX + 3, 13, bodyW - 6, 1, shadeColor(top, 8));
  px(g, bodyX, 11, 1, 5, topLight);
  px(g, bodyX + bodyW - 1, 11, 1, 5, shadeColor(top, -40));
  px(g, bodyX, 15, bodyW, 1, shadeColor(top, -45));
  if (wide) {
    px(g, 2, 10, 1, 3, top);
    px(g, 2, 11, 1, 2, topLight);
    px(g, 13, 10, 1, 3, top);
    px(g, 13, 11, 1, 2, topShade);
  }
  if (turtleneck) {
    px(g, bodyX + 2, 9, bodyW - 4, 2, top);
    px(g, bodyX + 2, 9, bodyW - 4, 1, topLight);
    px(g, bodyX + 1, 10, 1, 6, topShade);
    px(g, bodyX + bodyW - 2, 10, 1, 6, topShade);
    px(g, 7, 8, 2, 1, skinShade);
  } else {
    px(g, bodyX + 2, 10, bodyW - 4, 1, skinShade);
    px(g, bodyX + 1, 10, 1, 2, topLight);
  }
  // 벨트
  px(g, bodyX, 16, bodyW, 1, shadeColor(pants, -18));
  px(g, bodyX, 15, bodyW, 1, shadeColor(top, -30));
  px(g, bodyX + Math.floor(bodyW / 2) - 1, 16, 2, 1, '#e8c24a');

  // 팔 — 어깨는 붙어 있고 아래만 흔들립니다
  px(g, armX[0], 10, 2, 2, top);
  px(g, armX[1], 10, 2, 2, top);
  if (turtleneck) {
    px(g, armX[0], 12 + armL, 2, 4, top);
    px(g, armX[1], 12 + armR, 2, 4, top);
    px(g, armX[0], 12 + armL, 1, 3, topShade);
    px(g, armX[1], 12 + armR, 1, 3, topShade);
    px(g, armX[0], 16 + armL, 2, 1, skin);
    px(g, armX[1], 16 + armR, 2, 1, skin);
  } else {
    px(g, armX[0], 12 + armL, 2, 2, top);
    px(g, armX[1], 12 + armR, 2, 2, top);
    px(g, armX[0], 14 + armL, 2, 3, skin);
    px(g, armX[1], 14 + armR, 2, 3, skin);
    px(g, armX[0], 16 + armL, 2, 1, skinShade);
    px(g, armX[1], 16 + armR, 2, 1, skinShade);
  }

  // 앞치마
  if (look.apron) {
    px(g, bodyX + 1, 12, bodyW - 2, 4, look.apron);
    px(g, bodyX + 2, 10, 1, 3, look.apron);
    px(g, bodyX + bodyW - 3, 10, 1, 3, look.apron);
    px(g, bodyX + 1, 15, bodyW - 2, 1, shadeColor(look.apron, -24));
  }

  // 머리 — 모서리를 다듬은 8×8
  px(g, 5, 1, 6, 1, skin);
  px(g, 4, 2, 8, 6, skin);
  px(g, 5, 8, 6, 1, skin);
  px(g, 6, 9, 4, 1, skinShade);
  px(g, 3, 5, 1, 2, skinShade);
  px(g, 12, 5, 1, 2, skinShade);
  px(g, 4, 8, 1, 1, skinShade);
  px(g, 11, 8, 1, 1, skinShade);

  // 얼굴
  const eye = '#241c1c';
  const brow = shadeColor(hair, 10);
  if (dir === 'down') {
    px(g, 5, 5, 2, 1, brow);
    px(g, 9, 5, 2, 1, brow);
    px(g, 6, 6, 1, 1, eye);
    px(g, 9, 6, 1, 1, eye);
    px(g, 7, 8, 2, 1, lips);
    if (look.blush) { px(g, 4, 7, 1, 1, look.blush); px(g, 11, 7, 1, 1, look.blush); }
  } else if (dir === 'left') {
    px(g, 6, 5, 2, 1, brow);
    px(g, 7, 6, 1, 1, eye);
    px(g, 6, 8, 2, 1, lips);
  } else if (dir === 'right') {
    px(g, 8, 5, 2, 1, brow);
    px(g, 8, 6, 1, 1, eye);
    px(g, 8, 8, 2, 1, lips);
  }

  // 머리카락
  if (style === 'bob') {
    if (dir === 'up') {
      px(g, 4, 1, 8, 2, hair);
      px(g, 3, 2, 10, 7, hair);
      px(g, 4, 9, 8, 1, hair);
      px(g, 4, 2, 6, 1, hairL);
    } else if (dir === 'down') {
      px(g, 5, 1, 6, 1, hair);
      px(g, 3, 1, 10, 2, hair);
      px(g, 3, 3, 2, 7, hair);
      px(g, 11, 3, 2, 7, hair);
      px(g, 5, 3, 2, 1, hair);
      px(g, 9, 3, 2, 1, hair);
      px(g, 5, 2, 2, 1, hairL);
      px(g, 9, 2, 2, 1, hairL);
      px(g, 3, 9, 2, 1, shadeColor(hair, -18));
      px(g, 11, 9, 2, 1, shadeColor(hair, -18));
    } else if (dir === 'left') {
      px(g, 3, 1, 10, 3, hair);
      px(g, 3, 4, 3, 6, hair);
      px(g, 9, 3, 4, 1, hair);
      px(g, 5, 2, 4, 1, hairL);
      px(g, 3, 9, 3, 1, shadeColor(hair, -16));
    } else {
      px(g, 3, 1, 10, 3, hair);
      px(g, 10, 4, 3, 6, hair);
      px(g, 3, 3, 4, 1, hair);
      px(g, 6, 2, 4, 1, hairL);
      px(g, 10, 9, 3, 1, shadeColor(hair, -16));
    }
  } else {
    if (dir === 'up') {
      px(g, 4, 1, 8, 2, hair);
      px(g, 3, 2, 10, 7, hair);
      px(g, 4, 9, 8, 1, hair);
      px(g, 5, 2, 5, 1, hairL);
    } else if (dir === 'down') {
      px(g, 4, 1, 8, 1, hair);
      px(g, 3, 1, 10, 2, hair);
      px(g, 3, 3, 2, 2, hair);
      px(g, 11, 3, 2, 2, hair);
      px(g, 5, 3, 6, 1, hair);
      px(g, 6, 4, 2, 1, hair);
      px(g, 10, 4, 1, 1, hair);
      px(g, 5, 2, 5, 1, hairL);
    } else if (dir === 'left') {
      px(g, 4, 1, 8, 1, hair);
      px(g, 3, 1, 10, 3, hair);
      px(g, 3, 4, 2, 4, hair);
      px(g, 9, 3, 4, 1, hair);
      px(g, 5, 2, 4, 1, hairL);
    } else {
      px(g, 4, 1, 8, 1, hair);
      px(g, 3, 1, 10, 3, hair);
      px(g, 11, 4, 2, 4, hair);
      px(g, 3, 3, 4, 1, hair);
      px(g, 5, 2, 4, 1, hairL);
    }
  }

  if (look.hat) {
    px(g, 2, 2, 12, 2, look.hat);
    px(g, 4, 0, 8, 3, look.hat);
    px(g, 2, 4, 12, 1, 'rgba(0,0,0,0.16)');
  }
  g.restore();
}

function makeChar(look) {
  const out = {};
  for (const dir of ['down', 'up', 'left', 'right']) {
    out[dir] = [];
    for (let f = 0; f < 4; f++) {
      const c = makeCanvas(16, 24);
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      drawCharFrame(g, look, dir, f);
      out[dir].push(c);
    }
  }
  return out;
}

export const LOOKS = {
  // 유준 — 검은 머리 · 흰 피부 · 검은 반팔티/슬랙스/운동화 · 든든한 체형
  yujun: {
    skin: '#f8ddc6', skinShade: '#e4b797', hair: '#191619', hairLight: '#3d383f',
    style: 'short', build: 'broad', lips: '#b5786c',
    top: 'tee', topColor: '#26262e', topShade: '#15151b', sleeve: 'short',
    pants: '#1e1e26', shoe: '#141419', sole: '#cfcfd6',
  },
  // 지은 — 갈색 중단발 · 흰 피부 · 아이보리 목폴라/베이지 바지/슬리퍼 · 날씬한 체형
  jieun: {
    skin: '#fae3cf', skinShade: '#eac1a3', hair: '#6b4a30', hairLight: '#8d6845',
    style: 'bob', build: 'slim', lips: '#cf8d84', blush: '#f0b3a4',
    top: 'turtleneck', topColor: '#efe3c8', topShade: '#c9b795', sleeve: 'long',
    pants: '#cdb68c', shoe: '#b39c78', sole: '#8a7758',
  },
  // 마을 주민
  dal: {
    skin: '#f4cba6', skinShade: '#dfa97e', hair: '#7a3f2a', hairLight: '#9d5a3d',
    style: 'bob', build: 'slim', lips: '#c07f6c',
    top: 'tee', topColor: '#c9694a', topShade: '#a04f36', pants: '#4a3a52',
    shoe: '#5a4632', apron: '#f2e2c8',
  },
  momo: {
    skin: '#eec29c', skinShade: '#d6a279', hair: '#33363f', hairLight: '#565a66',
    style: 'short', build: 'broad', lips: '#b5786c',
    top: 'tee', topColor: '#5f86b8', topShade: '#44648e', pants: '#33414f',
    shoe: '#3d3a36', hat: '#d8b06a',
  },
  bori: {
    skin: '#e8b98f', skinShade: '#cf9a6e', hair: '#5a3a22', hairLight: '#7d5636',
    style: 'short', build: 'broad', lips: '#a86a58',
    top: 'tee', topColor: '#7f9a54', topShade: '#5f783c', pants: '#5a4632',
    shoe: '#4a3626', apron: '#ded2b0',
  },
};

export function buildChars() {
  return {
    boy: makeChar(LOOKS.yujun),
    girl: makeChar(LOOKS.jieun),
    dal: makeChar(LOOKS.dal),
    momo: makeChar(LOOKS.momo),
    bori: makeChar(LOOKS.bori),
  };
}

// ── 도구 · 아이템 아이콘 ────────────────────────────────
export function buildIcons() {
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

export function buildCrops(crops) {
  const out = {};
  for (const [id, meta] of Object.entries(crops)) {
    out[id] = [0, 1, 2, 3].map((s) => drawCropSprite(meta, s, id));
  }
  return out;
}
