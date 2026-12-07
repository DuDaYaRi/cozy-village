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

// ── 캐릭터 (v8 · 18×32 · 스타듀밸리식 2등신 비율 + 1px 외곽선) ──────
// 한 칸이 화면 픽셀 1개입니다. 발바닥 마지막 줄(y=31)이 캐릭터의 발끝입니다.
// 머리 13px(y0~12) · 상체 8px(y14~21) · 다리 10px(y22~31) — 스타듀밸리식 비율.
export const CHAR_W = 18;
export const CHAR_H = 32;

const CW = CHAR_W, CH = CHAR_H;
const FOOT = CH - 1;   // 31 · 발바닥
const HEM = 21;        // 21 · 상의 밑단
const SH = 14;         // 14 · 어깨 첫 줄
const NECK = 13;       // 13 · 목
const SKIN = '#f6d9c0'; // 손 아이콘 등에 쓰는 기본 살색

function shadeColor(hex, amt) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// 픽셀판 — 칸마다 [색, 그 부위의 가장 어두운 톤]을 기억해 두었다가
// 실루엣 바깥 한 칸에 그 어두운 톤으로 1px 테두리를 두릅니다.
class Sheet {
  constructor(w = CW, h = CH) {
    this.w = w; this.h = h;
    this.c = new Array(w * h).fill(null);
    this.e = new Array(w * h).fill(null);
  }

  set(x, y, col, edge) {
    if (!col || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    this.c[i] = col;
    this.e[i] = edge || col;
  }

  rect(x, y, w, h, col, edge) {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) this.set(x + i, y + j, col, edge);
    }
  }

  row(x, y, w, col, edge) { this.rect(x, y, w, 1, col, edge); }

  col(x, y, h, col, edge) { this.rect(x, y, 1, h, col, edge); }

  // [x0, x1, 색, 테두리색] 목록을 한 줄씩
  bands(y, list, edge) {
    for (const [x0, x1, col] of list) this.row(x0, y, x1 - x0 + 1, col, edge);
  }

  // 실루엣 바깥 1px 테두리 (안쪽 구멍도 함께)
  outline() {
    const { w, h } = this;
    const src = this.c.slice();
    const edg = this.e.slice();
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : x + y * w);
    const on = (x, y) => { const j = at(x, y); return j >= 0 && !!src[j]; };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = x + y * w;
        if (src[i]) continue;
        let col = null;
        if (on(x, y - 1)) col = edg[at(x, y - 1)];
        else if (on(x - 1, y)) col = edg[at(x - 1, y)];
        else if (on(x + 1, y)) col = edg[at(x + 1, y)];
        else if (on(x, y + 1)) col = edg[at(x, y + 1)];
        else {
          // 대각선으로만 맞닿은 모서리도 메워 테두리에 구멍이 생기지 않게
          for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            if (on(x + dx, y + dy) && !on(x + dx, y) && !on(x, y + dy)) {
              col = edg[at(x + dx, y + dy)];
              break;
            }
          }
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

function lookShape(L) {
  const broad = L.build === 'broad';
  return {
    broad,
    bob: L.hairStyle === 'bob',
    torso: broad ? [4, 13] : [5, 12],       // 몸통 x0·x1
    arm: broad ? [2, 14] : [3, 13],         // 왼팔·오른팔 x0 (2px 폭)
    leg: broad ? [4, 10] : [5, 10],         // 왼다리·오른다리 x0
    legW: broad ? 4 : 3,
  };
}

// 4프레임 걷기 — 다리: 들기(lift)·벌리기(dx) / 팔: -1 뒤 · 0 그대로 · +1 앞
const LEG_POSE = [
  [{ dx: 0, lift: 0 }, { dx: 0, lift: 0 }],
  [{ dx: -1, lift: 1 }, { dx: 0, lift: 0 }],
  [{ dx: 0, lift: 1 }, { dx: 0, lift: 0 }],
  [{ dx: 0, lift: 0 }, { dx: 1, lift: 1 }],
];
const ARM_POSE = [[0, 0], [-1, 1], [0, 0], [1, -1]];

// ── 다리 ───────────────────────────────────────────────
function legsFrontBack(G, L, k, f) {
  const footH = L.foot === 'slipper' ? 2 : 3;
  const p = L.pants;
  for (let i = 0; i < 2; i++) {
    const st = LEG_POSE[f][i];
    const x = k.leg[i] + st.dx;
    const w = k.legW;
    const ftop = FOOT - footH + 1 - st.lift;
    // 바지 — 왼쪽은 밝게, 오른쪽은 그늘 / 밑단 위는 살짝 어둡게
    G.rect(x, 22, w, ftop - 22, p[1], p[3]);
    G.col(x, 22, ftop - 22, p[0], p[3]);
    G.col(x + w - 1, 22, ftop - 22, p[2], p[3]);
    G.row(x, 22, w, p[2], p[3]);                    // 상의 밑단 그늘
    G.row(x, 22, 1, p[0], p[3]);
    // 발 — 바깥쪽으로 1px 넓게
    const sx = i === 0 ? x - 1 : x;
    const sw = w + 1;
    G.rect(sx, ftop, sw, footH, L.shoe[1], L.shoe[3]);
    G.row(sx, ftop, sw, L.shoe[0], L.shoe[3]);
    G.row(sx, ftop + footH - 1, sw, L.sole, L.shoe[3]);
    G.set(i === 0 ? sx : sx + sw - 1, ftop, L.shoe[2], L.shoe[3]);
  }
}

// ── 몸통 ───────────────────────────────────────────────
function torsoFrontBack(G, L, k, f, Y, back) {
  const top = L.top;
  const [x0, x1] = k.torso;
  for (let y = SH; y <= HEM; y++) {
    const inset = (y === SH || y >= 20) ? 1 : 0;
    G.row(x0 + inset, Y(y), x1 - x0 + 1 - inset * 2, top[1], top[3]);
  }
  G.row(x0 + 1, Y(SH), x1 - x0 - 1, top[0], top[3]);          // 어깨 하이라이트
  G.row(x0 + 1, Y(HEM), x1 - x0 - 1, top[2], top[3]);         // 밑단 그늘
  G.col(x0, Y(SH + 1), HEM - SH - 1, top[0], top[3]);         // 왼쪽 결
  G.col(x1, Y(SH + 1), HEM - SH - 1, top[2], top[3]);         // 오른쪽 그늘
  G.col(x1 - 1, Y(SH + 1), HEM - SH - 1, top[2], top[3]);
  G.col(x0 + 2, Y(SH + 2), 3, top[0], top[3]);                // 옷자락 결

  if (!back && L.topKind === 'turtleneck') {
    // 목폴라 깃 — 목을 감싸 올라옵니다
    G.row(x0 + 2, Y(NECK), x1 - x0 - 3, top[1], top[3]);
    G.row(x0 + 2, Y(NECK), x1 - x0 - 3, top[0], top[3]);
    G.row(x0 + 3, Y(NECK + 1), x1 - x0 - 5, top[2], top[3]);
  }
  if (back) G.row(x0 + 2, Y(SH + 1), x1 - x0 - 3, top[2], top[3]);   // 등판 깃

  // 앞치마
  if (L.apron) {
    const ap = L.apron;
    G.rect(x0 + 1, Y(18), x1 - x0 - 1, 4, ap[1], ap[3]);
    G.row(x0 + 1, Y(18), x1 - x0 - 1, ap[0], ap[3]);
    G.row(x0 + 1, Y(HEM), x1 - x0 - 1, ap[2], ap[3]);
    G.set(x0 + 1, Y(SH + 2), ap[1], ap[3]);
    G.set(x1 - 1, Y(SH + 2), ap[1], ap[3]);
    G.set(x0 + 2, Y(16), ap[1], ap[3]);
    G.set(x1 - 2, Y(16), ap[1], ap[3]);
  }
}

// ── 팔 ─────────────────────────────────────────────────
function armsFrontBack(G, L, k, f, Y) {
  const top = L.top, sk = L.skin;
  const swing = ARM_POSE[f];
  const long = L.sleeve === 'long';
  const [tx0, tx1] = k.torso;
  for (let i = 0; i < 2; i++) {
    const x0 = k.arm[i];
    const sw = i === 0 ? swing[0] : swing[1];
    const y0 = Y(SH + 1) + (sw > 0 ? 1 : 0);
    const yEnd = Y(HEM - 1) + (sw < 0 ? -1 : 0);
    const sleeveEnd = y0 + 2;
    G.set(i === 0 ? x0 + 1 : x0, Y(SH), top[1], top[3]);       // 어깨 둥글게
    for (let y = y0; y <= yEnd; y++) {
      const sleeve = long || y <= sleeveEnd;
      const col = sleeve
        ? (y === y0 ? top[0] : top[1])
        : (y === yEnd ? sk[1] : sk[0]);
      const edge = sleeve ? top[3] : sk[3];
      G.row(x0, y, 2, col, edge);
      G.set(i === 0 ? x0 : x0 + 1, y, sleeve ? top[2] : sk[1], edge);   // 바깥 결
    }
    // 몸통과의 경계 — 어두운 1px 선
    G.col(i === 0 ? tx0 : tx1, y0, yEnd - y0 + 1, top[3], top[3]);
  }
}

// ── 얼굴 (정면) ────────────────────────────────────────
function faceFront(G, L, k, Y) {
  const sk = L.skin;
  const x0 = 4, x1 = 13;             // 옆머리(2px)가 얼굴을 감쌉니다
  const face = [
    [5, x0, x1], [6, x0, x1], [7, x0, x1], [8, x0, x1],
    [9, x0, x1], [10, x0, x1], [11, x0 + 1, x1 - 1],
  ];
  for (const [y, a, b] of face) G.row(a, Y(y), b - a + 1, sk[0], sk[3]);
  G.row(x0 + 2, Y(12), x1 - x0 - 3, sk[1], sk[3]);      // 턱 밑 그늘
  G.col(x1, Y(6), 5, sk[1], sk[3]);                     // 빛 반대쪽 볼
  G.set(x1 - 1, Y(11), sk[1], sk[3]);
  G.row(7, Y(NECK), 4, sk[1], sk[3]);                   // 목
  G.row(8, Y(NECK), 2, sk[0], sk[3]);

  if (k.bob) {
    // 지은 — 큰 눈: 바깥 어두운 테 + 갈색 눈동자 + 반짝임
    for (const [x, inner] of [[5, 1], [10, 0]]) {
      const out = inner ? x : x + 2;
      const mid = x + 1;
      const inn = inner ? x + 2 : x;
      G.set(out, Y(8), L.eye, L.eye);
      G.set(out, Y(9), L.eye, L.eye);
      G.set(mid, Y(8), L.iris, L.eye);
      G.set(mid, Y(9), L.irisDark, L.eye);
      G.set(inn, Y(8), L.iris, L.eye);
      G.set(inn, Y(9), L.iris, L.eye);
      G.set(inner ? mid : inn, Y(8), '#ffffff', L.eye);
    }
  } else {
    // 유준 — 순한 2px 눈 (어두운 눈동자 + 안쪽 하이라이트)
    for (const [x] of [[6], [10]]) {
      G.rect(x, Y(8), 2, 2, L.eye, L.eye);
      G.set(x, Y(8), '#ffffff', L.eye);
    }
  }
  // 입 — 은은하게
  G.set(8, Y(11), L.lip, sk[3]);
  G.set(9, Y(11), L.lipShade || L.lip, sk[3]);
  if (L.blush) {
    G.set(x0, Y(10), L.blush, sk[3]);
    G.set(x0 + 1, Y(10), L.blush, sk[3]);
    G.set(x1 - 1, Y(10), L.blush, sk[3]);
    G.set(x1, Y(10), L.blush, sk[3]);
  }
}

function faceBack(G, L, k, Y) {
  G.row(7, Y(NECK), 4, L.skin[1], L.skin[3]);   // 목덜미
}

// ── 머리카락 ───────────────────────────────────────────
function hairFront(G, L, k, Y) {
  const hr = L.hair;
  const e = hr[3];
  const [base, light, shade] = [hr[1], hr[0], hr[2]];
  const hi = L.hairShine || '#f4efe6';
  // 정수리 ~ 옆머리
  G.bands(Y(0), [[6, 11, base]], e);
  G.bands(Y(1), [[4, 13, base]], e);
  G.bands(Y(2), [[3, 5, light], [6, 12, base], [13, 14, shade]], e);
  G.bands(Y(3), [[2, 4, light], [5, 13, base], [14, 15, shade]], e);
  G.bands(Y(4), [[2, 3, light], [4, 13, base], [14, 15, shade]], e);
  G.bands(Y(5), [[2, 12, base], [13, 15, shade]], e);
  G.set(5, Y(1), hi, e);           // 하이라이트 반짝임
  G.set(6, Y(1), hi, e);

  if (k.bob) {
    // 앞머리 — 이마를 덮고, 옆머리가 볼 옆으로 흐릅니다
    G.bands(Y(6), [[2, 15, base]], e);
    G.bands(Y(7), [[2, 3, shade], [5, 6, base], [11, 12, base], [13, 15, shade]], e);
    G.bands(Y(8), [[2, 3, base], [14, 15, shade]], e);
    G.bands(Y(9), [[2, 3, base], [14, 15, shade]], e);
    G.bands(Y(10), [[3, 3, shade], [14, 14, shade]], e);
    G.bands(Y(11), [[4, 4, shade], [13, 13, shade]], e);
    G.set(3, Y(7), hr[1], e);
    G.set(14, Y(7), hr[2], e);
    G.set(4, Y(6), hr[0], e);      // 앞머리 하이라이트
    G.set(5, Y(6), hr[0], e);
  } else {
    // 앞머리 — 두 갈래로 갈라지고 옆머리는 턱 근처까지
    G.bands(Y(6), [[2, 4, base], [8, 9, shade], [13, 15, base]], e);
    G.bands(Y(7), [[2, 3, shade], [4, 4, base], [13, 13, base], [14, 15, shade]], e);
    G.bands(Y(8), [[2, 3, base], [14, 15, shade]], e);
    G.bands(Y(9), [[2, 3, base], [14, 15, shade]], e);
    G.bands(Y(10), [[3, 3, shade], [14, 14, shade]], e);
    G.set(3, Y(6), hr[0], e);
    G.set(14, Y(6), hr[2], e);
  }
}

function hairBack(G, L, k, Y) {
  const hr = L.hair;
  const e = hr[3];
  const [base, light, shade] = [hr[1], hr[0], hr[2]];
  const hi = L.hairShine || '#f4efe6';
  G.bands(Y(0), [[6, 11, base]], e);
  G.bands(Y(1), [[4, 13, base]], e);
  G.bands(Y(2), [[3, 5, light], [6, 14, base]], e);
  G.bands(Y(3), [[2, 4, light], [5, 15, base]], e);
  G.bands(Y(4), [[2, 3, light], [4, 15, base]], e);
  for (let y = 5; y <= 10; y++) G.row(2, Y(y), 14, base, e);
  G.set(5, Y(1), hi, e);
  G.set(6, Y(1), hi, e);
  G.col(9, Y(2), 4, shade, e);                 // 가르마
  G.bands(Y(5), [[14, 15, shade]], e);
  G.bands(Y(6), [[13, 15, shade]], e);
  G.bands(Y(7), [[12, 15, shade]], e);
  G.bands(Y(8), [[11, 15, shade]], e);
  G.bands(Y(9), [[10, 15, shade]], e);
  G.bands(Y(10), [[2, 15, shade]], e);         // 아래쪽 그늘
  G.bands(Y(11), [[3, 14, base]], e);
  G.bands(Y(12), [[4, 13, base]], e);
  if (k.bob) {
    G.bands(Y(11), [[3, 6, shade], [11, 14, shade], [7, 10, base]], e);
    G.bands(Y(12), [[4, 13, shade], [6, 11, base]], e);
  } else {
    G.bands(Y(11), [[3, 5, shade], [10, 14, shade], [6, 9, base]], e);
    G.row(6, Y(12), 6, L.skin[1], L.skin[3]);  // 목덜미
    G.row(7, Y(12), 4, L.skin[0], L.skin[3]);
    G.set(4, Y(12), shade, e);
    G.set(13, Y(12), shade, e);
  }
}

// ── 옆모습 (왼쪽을 봄 · 오른쪽은 좌우 반전) ─────────────
// ── 옆모습 (왼쪽을 봄 · 오른쪽은 좌우 반전) ─────────────
function drawSide(G, L, k, f) {
  const bob = f === 1 || f === 3 ? -1 : 0;
  const Y = (y) => y + bob;
  const sk = L.skin, hr = L.hair, e = hr[3];
  const [base, light, shade] = [hr[1], hr[0], hr[2]];
  const hi = L.hairShine || '#f4efe6';
  const broad = k.broad;
  const footH = L.foot === 'slipper' ? 2 : 3;

  // ── 다리 — 뒤(먼 쪽)부터, 앞뒤로 교차 ──
  const pose = [
    { near: 0, far: 0, nearLift: 0, farLift: 0 },
    { near: -2, far: 2, nearLift: 0, farLift: 1 },
    { near: 1, far: -1, nearLift: 0, farLift: 0 },
    { near: 2, far: -2, nearLift: 1, farLift: 0 },
  ][f];
  const drawLeg = (hipX, dx, lift, far) => {
    const p = L.pants;
    const ftop = FOOT - footH + 1 - lift;
    G.rect(hipX + dx, 22, 3, ftop - 22, far ? p[2] : p[1], p[3]);
    G.col(hipX + dx, 22, ftop - 22, far ? p[1] : p[0], p[3]);
    G.col(hipX + dx + 2, 22, ftop - 22, p[3], p[3]);
    const fx = hipX + dx - 2;                    // 발끝이 앞(왼쪽)으로
    G.rect(fx, ftop, 5, footH, far ? L.shoe[2] : L.shoe[1], L.shoe[3]);
    G.row(fx, ftop, 5, far ? L.shoe[1] : L.shoe[0], L.shoe[3]);
    G.row(fx, ftop + footH - 1, 5, far ? shadeColor(L.sole, -30) : L.sole, L.shoe[3]);
  };
  drawLeg(9, pose.far, pose.farLift, true);
  drawLeg(6, pose.near, pose.nearLift, false);

  // ── 목 ──
  G.row(7, Y(NECK), 3, sk[1], sk[3]);

  // ── 몸통 (앞이 밝고 등이 어둡습니다) ──
  const x0 = broad ? 5 : 6, x1 = broad ? 13 : 12;
  const swing = f === 1 ? -1 : f === 3 ? 1 : 0;
  G.col(x1 - 1, Y(SH + 2), 5, L.top[2], L.top[3]);          // 등쪽 그늘
  for (let y = SH; y <= HEM; y++) {
    const inset = (y === SH || y >= 20) ? 1 : 0;
    G.row(x0 + inset, Y(y), x1 - x0 + 1 - inset * 2, L.top[1], L.top[3]);
  }
  G.row(x0 + 1, Y(SH), x1 - x0 - 1, L.top[0], L.top[3]);
  G.col(x0, Y(SH + 1), HEM - SH - 1, L.top[0], L.top[3]);
  G.col(x1, Y(SH + 1), HEM - SH - 1, L.top[2], L.top[3]);
  G.row(x0 + 1, Y(HEM), x1 - x0 - 1, L.top[2], L.top[3]);
  if (L.topKind === 'turtleneck') {
    G.row(x0 + 1, Y(NECK), x1 - x0 - 1, L.top[1], L.top[3]);
    G.row(x0 + 2, Y(NECK), x1 - x0 - 3, L.top[0], L.top[3]);
    G.row(x0 + 1, Y(NECK + 1), x1 - x0 - 1, L.top[2], L.top[3]);
  }
  if (L.apron) {
    const ap = L.apron;
    G.rect(x0, Y(18), x1 - x0, 4, ap[1], ap[3]);
    G.row(x0, Y(18), x1 - x0, ap[0], ap[3]);
    G.row(x0, Y(HEM), x1 - x0, ap[2], ap[3]);
  }

  // ── 가까운 팔 ──
  const ax = x0 + (swing > 0 ? -1 : swing < 0 ? 1 : 0);
  const ay = Y(SH + 1) + (swing > 0 ? 1 : 0);
  const aEnd = Y(HEM - 1) + (swing < 0 ? -1 : 0);
  const long = L.sleeve === 'long';
  for (let y = ay; y <= aEnd; y++) {
    const sleeve = long || y <= ay + 2;
    G.row(ax, y, 2, sleeve ? (y === ay ? L.top[0] : L.top[1]) : sk[0], sleeve ? L.top[3] : sk[3]);
    G.set(ax, y, sleeve ? L.top[0] : sk[0], sleeve ? L.top[3] : sk[3]);
    G.set(ax + 1, y, sleeve ? L.top[2] : sk[1], sleeve ? L.top[3] : sk[3]);
  }
  G.col(ax + 2, ay + 1, aEnd - ay - 1, L.top[3], L.top[3]);   // 뒤쪽 경계

  // ── 얼굴 (왼쪽을 향함) ──
  const face = [
    [6, 6, 9], [7, 5, 9], [8, 5, 9], [9, 5, 9], [10, 5, 9], [11, 6, 8],
  ];
  for (const [y, a2, b2] of face) G.row(a2, Y(y), b2 - a2 + 1, sk[0], sk[3]);
  G.row(6, Y(12), 2, sk[1], sk[3]);             // 턱 그늘
  G.set(8, Y(11), sk[1], sk[3]);
  G.set(4, Y(9), sk[0], sk[3]);                 // 콧등
  G.set(4, Y(10), sk[1], sk[3]);                // 코끝
  G.col(9, Y(6), 6, sk[2], sk[3]);              // 뒤쪽 볼 그늘
  G.set(9, Y(8), sk[1], sk[3]);                 // 귀
  G.set(9, Y(9), sk[1], sk[3]);

  // 눈 · 입 — 앞머리 바로 아래
  if (k.bob) {
    G.set(6, Y(8), '#ffffff', L.eye);
    G.set(6, Y(9), L.iris, L.eye);
    G.set(7, Y(8), L.irisDark, L.eye);
    G.set(7, Y(9), L.irisDark, L.eye);
  } else {
    G.set(6, Y(8), '#ffffff', L.eye);
    G.set(6, Y(9), L.eye, L.eye);
    G.set(7, Y(9), L.eye, L.eye);
  }
  G.set(5, Y(10), L.lip, sk[3]);
  G.set(6, Y(10), L.lipShade || L.lip, sk[3]);
  if (L.blush) G.set(5, Y(11), L.blush, sk[3]);

  // ── 머리카락 ──
  G.bands(Y(0), [[5, 12, base]], e);
  G.bands(Y(1), [[4, 13, base]], e);
  G.bands(Y(2), [[3, 5, light], [6, 14, base]], e);
  G.bands(Y(3), [[3, 4, light], [5, 14, base]], e);
  G.bands(Y(4), [[3, 4, light], [5, 13, base], [14, 14, shade]], e);
  G.set(5, Y(1), hi, e);
  G.set(6, Y(1), hi, e);
  G.col(13, Y(2), 3, shade, e);

  if (k.bob) {
    // 뒤통수 — 목덜미까지 덮는 중단발
    for (let y = 5; y <= 9; y++) G.row(10, Y(y), 5, base, e);
    G.bands(Y(7), [[13, 14, shade]], e);
    G.bands(Y(8), [[12, 14, shade]], e);
    G.bands(Y(9), [[10, 14, shade]], e);
    G.bands(Y(10), [[10, 13, shade]], e);
    G.bands(Y(11), [[10, 12, shade]], e);
    G.bands(Y(12), [[11, 12, shade]], e);
    G.bands(Y(5), [[4, 9, base]], e);                     // 앞머리
    G.bands(Y(6), [[4, 7, base], [8, 8, base]], e);
    G.bands(Y(7), [[4, 5, shade], [6, 6, shade]], e);     // 앞머리 끝
    G.bands(Y(9), [[10, 14, shade]], e);
    G.set(4, Y(5), hr[0], e);
    G.set(5, Y(5), hi, e);
  } else {
    // 짧은 머리 — 뒤통수는 귀 아래까지
    for (let y = 5; y <= 8; y++) G.row(10, Y(y), 5, base, e);
    G.bands(Y(7), [[13, 14, shade]], e);
    G.bands(Y(8), [[12, 14, shade]], e);
    G.bands(Y(9), [[10, 14, shade]], e);
    G.bands(Y(10), [[11, 13, shade]], e);
    G.bands(Y(5), [[4, 9, base]], e);                     // 앞머리
    G.bands(Y(6), [[4, 7, base], [8, 8, base]], e);
    G.bands(Y(7), [[4, 5, shade]], e);                    // 앞머리 끝
    G.set(4, Y(5), hr[0], e);
    G.set(5, Y(5), hi, e);
  }

  if (L.hat) hat(G, L, Y(0));
}

function hat(G, L, y0) {
  const h = L.hat;
  G.row(1, y0 + 3, 16, h[1], h[3]);      // 챙
  G.row(1, y0 + 4, 16, h[2], h[3]);
  G.row(5, y0, 8, h[1], h[3]);           // 왕관
  G.row(4, y0 + 1, 10, h[1], h[3]);
  G.row(4, y0 + 2, 10, h[2], h[3]);
  G.row(5, y0, 6, h[0], h[3]);
  G.row(4, y0 + 1, 4, h[0], h[3]);
  G.row(9, y0 + 2, 4, h[2], h[3]);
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
  // 유준 — 검은 머리 · 흰 피부 · 검은 반팔티/슬랙스/검정 운동화 · 든든한 체형
  yujun: {
    build: 'broad', hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f8dcc4', '#e7bfa4', '#d2a184', '#b08063'],
    hair: ['#565064', '#2b2732', '#191621', '#0b0810'],
    hairShine: '#7a7488',
    top: ['#4a4a58', '#353541', '#21212a', '#0a0a0f'],
    pants: ['#2c2c37', '#1c1c24', '#111117', '#050508'],
    shoe: ['#34343d', '#1a1a20', '#0f0f15', '#030305'],
    sole: '#d6d6de',
    eye: '#231a20', brow: '#191621', lip: '#c99184', lipShade: '#b07f74',
  },
  // 지은 — 갈색 중단발 · 흰 피부 · 아이보리 목폴라/베이지 바지/슬리퍼 · 날씬한 체형
  jieun: {
    build: 'slim', hairStyle: 'bob', sleeve: 'long', topKind: 'turtleneck', foot: 'slipper',
    skin: ['#fadfc8', '#ecc3a8', '#d8a98c', '#b98a70'],
    hair: ['#a9754c', '#7a5133', '#523420', '#2a190e'],
    hairShine: '#d7a878',
    top: ['#fffdf6', '#f4ecdc', '#dccbab', '#8b7860'],
    pants: ['#e0c69c', '#c9ac80', '#a98c62', '#75583a'],
    shoe: ['#b98f5e', '#9c7549', '#7e5c36', '#4e3820'],
    sole: '#8f7148',
    eye: '#3a2a33', iris: '#8a5636', irisDark: '#4a2c1e',
    brow: '#523420', lip: '#d09a92', lipShade: '#bb8079', blush: '#f0aaa2',
  },
  // 마을 주민
  dal: {
    build: 'slim', hairStyle: 'bob', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f4d0b0', '#e0b08c', '#c9946f', '#a1724f'],
    hair: ['#d08a56', '#a45f34', '#713c1d', '#3b1f0f'],
    hairShine: '#f0b47c',
    top: ['#f2a984', '#dd8462', '#b66245', '#73392a'],
    pants: ['#7b6a8c', '#5f5274', '#453b58', '#241d32'],
    shoe: ['#9a7a58', '#7a5c3e', '#5b432c', '#321f11'],
    sole: '#6a4f36',
    eye: '#2c2128', brow: '#713c1d', lip: '#c07a6a',
    apron: ['#fdf5e4', '#f0e2c4', '#d8c6a2', '#9c8862'],
  },
  momo: {
    build: 'broad', hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#f2c9a4', '#dda87f', '#c48d64', '#94603c'],
    hair: ['#6b7082', '#3d414c', '#292c36', '#121419'],
    hairShine: '#9aa0b0',
    top: ['#9fc2e8', '#7099c8', '#4d6f9c', '#2b405c'],
    pants: ['#5a6b78', '#3f4d58', '#2c3740', '#141b21'],
    shoe: ['#5a5650', '#3f3c38', '#2c2a26', '#131211'],
    sole: '#8a857c',
    eye: '#241c20', brow: '#292c36', lip: '#b5786c',
    hat: ['#f7e0a8', '#ddb56e', '#b78d4a', '#73552a'],
  },
  bori: {
    build: 'broad', hairStyle: 'short', sleeve: 'short', topKind: 'tee', foot: 'shoe',
    skin: ['#eec09a', '#d5a077', '#b98459', '#8a5c36'],
    hair: ['#9a7852', '#634229', '#422b18', '#22140a'],
    hairShine: '#c69c68',
    top: ['#b6cf8a', '#8aa75f', '#647f42', '#3a4c22'],
    pants: ['#8a7150', '#634d36', '#472f1e', '#22160d'],
    shoe: ['#7a5c40', '#4f3a28', '#382818', '#1a1108'],
    sole: '#6b5136',
    eye: '#241c20', brow: '#422b18', lip: '#a86a58',
    apron: ['#f2ead4', '#ded2b0', '#c2b48c', '#8a7d5a'],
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
